use tahfidz_core::{
    db,
    error::CoreError,
    quran::{
        self,
        ranges::{AyahRange, summary},
    },
};
const TEXT: &str = include_str!("../../src-tauri/resources/quran/quran-uthmani.txt");
const XML: &str = include_str!("../../src-tauri/resources/quran/quran-data.xml");
fn range(a: &str, b: &str) -> AyahRange {
    AyahRange {
        start: a.into(),
        end: b.into(),
    }
}
fn database() -> rusqlite::Connection {
    db::open(":memory:".as_ref()).unwrap()
}
#[test]
fn checksums_and_rollback() {
    let mut c = database();
    assert!(matches!(quran::page(&c, 1), Err(CoreError::QuranNotReady)));
    assert!(quran::install(&mut c, &TEXT[1..], XML).is_err());
    assert!(quran::install(&mut c, TEXT, &XML[1..]).is_err());
    c.execute_batch("CREATE TRIGGER fail BEFORE INSERT ON edition_words WHEN NEW.position=3 BEGIN SELECT RAISE(ABORT,'stop'); END;").unwrap();
    assert!(matches!(
        quran::install(&mut c, TEXT, XML),
        Err(CoreError::Sqlite(_))
    ));
    for table in ["quran_datasets", "surahs", "ayahs", "edition_words"] {
        assert_eq!(
            c.query_row(&format!("SELECT count(*) FROM {table}"), [], |r| r
                .get::<_, i64>(0))
                .unwrap(),
            0
        );
    }
}
#[test]
fn complete_and_verbatim() {
    let mut c = database();
    quran::install(&mut c, TEXT, XML).unwrap();
    quran::install(&mut c, TEXT, XML).unwrap();
    assert_eq!(quran::surahs(&c).unwrap().len(), 114);
    let mut query = c
        .prepare("SELECT text_uthmani FROM ayahs ORDER BY global_order")
        .unwrap();
    let stored = query
        .query_map([], |r| r.get::<_, String>(0))
        .unwrap()
        .collect::<rusqlite::Result<Vec<_>>>()
        .unwrap();
    assert_eq!(stored.len(), 6236);
    assert!(
        stored.iter().map(String::as_str).eq(TEXT
            .lines()
            .filter(|l| !l.starts_with('#'))
            .filter_map(|l| l.splitn(3, '|').nth(2)))
    );
    let j = quran::juz(&c).unwrap();
    assert_eq!(j.len(), 30);
    assert_eq!(j[29].end, "114:6");
    let p = quran::page(&c, 1).unwrap();
    assert_eq!(p.surahs_starting, [1]);
    assert_eq!(p.ayahs.len(), 7);
    let a = &p.ayahs[0];
    assert_eq!(
        a.text,
        TEXT.lines().next().unwrap().strip_prefix("1|1|").unwrap()
    );
    assert_eq!(
        a.words.iter().map(|w| w.text.as_str()).collect::<Vec<_>>(),
        a.text.split_whitespace().collect::<Vec<_>>()
    );
    assert_eq!(
        quran::page(&c, 604).unwrap().ayahs.last().unwrap().key,
        "114:6"
    );
    assert!(quran::page(&c, 605).is_err());
    assert_eq!(quran::ayahs(&c, &range("1:1", "3:7")).unwrap().len(), 300);
    assert!(quran::ayahs(&c, &range("1:1", "3:8")).is_err());
}
#[test]
fn union_pages_and_validation() {
    let mut c = database();
    quran::install(&mut c, TEXT, XML).unwrap();
    for (a, b, count, pages) in [
        ("1:1", "1:3", 3, "0.43"),
        ("1:1", "2:2", 9, "1.40"),
        ("1:7", "2:1", 2, "0.34"),
        ("1:1", "114:6", 6236, "604.00"),
    ] {
        let s = summary(&c, &[range(a, b)]).unwrap();
        assert_eq!(s.ayah_count, count);
        assert_eq!(s.page_count, pages);
    }
    let s = summary(
        &c,
        &[
            range("2:1", "2:3"),
            range("1:6", "2:2"),
            range("2:5", "2:5"),
        ],
    )
    .unwrap();
    assert_eq!(s.union, [range("1:6", "2:3"), range("2:5", "2:5")]);
    assert_eq!(s.ayah_count, 6);
    for rs in [
        vec![],
        vec![range("1:8", "2:2")],
        vec![range("2:1", "1:7")],
        vec![range("01:1", "1:7")],
    ] {
        assert!(matches!(summary(&c, &rs), Err(CoreError::Validation(_))));
    }
}
#[test]
fn indonesian_surah_names_and_bismillah_decoration() {
    let mut c = database();
    quran::install(&mut c, TEXT, XML).unwrap();
    let s = quran::surahs(&c).unwrap();
    assert_eq!(s[0].name_local, "Al-Fatihah");
    assert_eq!(s[35].name_local, "Yasin");
    assert_eq!(s[77].name_local, "An-Naba'");
    assert_eq!(s[113].name_local, "An-Nas");
    assert_eq!(s[35].name_latin, "Yaseen", "tname Tanzil tetap disimpan");

    let kinds = |key: &str| {
        quran::ayahs(&c, &range(key, key)).unwrap()[0]
            .words
            .iter()
            .map(|w| w.kind.clone())
            .collect::<Vec<_>>()
    };
    assert_eq!(kinds("2:1"), ["decoration", "decoration", "decoration", "decoration", "word"]);
    assert!(kinds("1:1").iter().all(|k| k == "word"), "Al-Fatihah 1 adalah ayat");
    assert!(kinds("9:1").iter().all(|k| k == "word"), "At-Taubah tanpa basmalah");
    assert!(kinds("2:2").iter().all(|k| k == "word"));
    let decorations = |c: &rusqlite::Connection| {
        c.query_row("SELECT count(*) FROM edition_words WHERE token_kind='decoration'", [], |r| r.get::<_, i64>(0))
            .unwrap()
    };
    assert_eq!(decorations(&c), 112 * 4);
    c.execute_batch(quran::REFERENCE_FIXUPS).unwrap();
    assert_eq!(decorations(&c), 112 * 4, "perapian idempoten");
}
#[test]
fn reference_fixups_apply_to_existing_database_on_open() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("lama.sqlite");
    {
        let mut c = db::open(&path).unwrap();
        quran::install(&mut c, TEXT, XML).unwrap();
        // Tiru database lama: nama Inggris dan basmalah masih kata biasa.
        c.execute_batch("UPDATE surahs SET name_local='The Opening' WHERE number=1; UPDATE edition_words SET token_kind='word';")
            .unwrap();
    }
    let c = db::open(&path).unwrap();
    assert_eq!(quran::surahs(&c).unwrap()[0].name_local, "Al-Fatihah");
    assert_eq!(
        c.query_row("SELECT count(*) FROM edition_words WHERE token_kind='decoration'", [], |r| r.get::<_, i64>(0))
            .unwrap(),
        112 * 4
    );
}
