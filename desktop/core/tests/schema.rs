use tahfidz_core::db;

#[test]
fn program_publication_freezes_version_and_ranges() {
    let c = db::open(":memory:".as_ref()).unwrap();
    assert!(!tahfidz_core::settings::quran_ready(&c).unwrap());
    c.execute_batch(
        "INSERT INTO quran_datasets VALUES('d','sintetis','','1','','','','','active','t');
        INSERT INTO surahs VALUES('s','d',1,'','','','meccan',1);
        INSERT INTO ayahs VALUES('a','d','s',1,1,1,1,'DATA SINTETIS');
        INSERT INTO programs VALUES('p','P',NULL,'t','t');
        INSERT INTO program_versions VALUES('v','p',1,'d','P',NULL,NULL,NULL,'draft',NULL,'t','t');
        INSERT INTO program_ranges VALUES('r','v','a','a',1);
        UPDATE program_versions SET status='published',published_at='t';",
    )
    .unwrap();
    assert!(tahfidz_core::settings::quran_ready(&c).unwrap());
    for sql in [
        "UPDATE program_versions SET name_snapshot='X'",
        "UPDATE program_ranges SET sort_order=2",
        "DELETE FROM program_ranges",
        "INSERT INTO program_ranges VALUES('r2','v','a','a',2)",
    ] {
        assert!(
            c.execute(sql, [])
                .unwrap_err()
                .to_string()
                .contains("program_version_published")
        );
    }
}
#[test]
fn upgrade_from_v1_preserves_metadata_and_installs_all_tables() {
    let dir = tempfile::tempdir().unwrap();
    let p = dir.path().join("upgrade.sqlite");
    let c = rusqlite::Connection::open(&p).unwrap();
    c.execute_batch(include_str!("../src/db/migrations/0001_app_meta.sql"))
        .unwrap();
    c.execute_batch("PRAGMA user_version=1; INSERT INTO app_meta VALUES ('test','ok');")
        .unwrap();
    drop(c);
    let c = db::open(&p).unwrap();
    assert_eq!(db::schema_version(&c).unwrap(), db::SCHEMA_VERSION);
    assert_eq!(
        c.query_row(
            "SELECT count(*) FROM sqlite_schema WHERE type='table' AND name NOT LIKE 'sqlite_%'",
            [],
            |r| r.get::<_, i32>(0)
        )
        .unwrap(),
        33
    );
    assert_eq!(
        c.query_row("SELECT value FROM app_meta WHERE key='test'", [], |r| {
            r.get::<_, String>(0)
        })
        .unwrap(),
        "ok"
    );
}
#[test]
fn active_membership_unique_until_closed() {
    let c = db::open(":memory:".as_ref()).unwrap();
    c.execute_batch(
        "INSERT INTO students(id,code,name,created_at,updated_at) VALUES('s','1','S','t','t');
 INSERT INTO study_groups VALUES('g','G',NULL,'t','t');
 INSERT INTO group_memberships VALUES('1','g','s','t',NULL);",
    )
    .unwrap();
    let add = "INSERT INTO group_memberships VALUES('2','g','s','t',NULL)";
    assert!(c.execute(add, []).is_err());
    c.execute("UPDATE group_memberships SET left_at='t'", [])
        .unwrap();
    c.execute(add, []).unwrap();
}
#[test]
fn published_versions_and_children_are_frozen() {
    let c = db::open(":memory:".as_ref()).unwrap();
    c.execute_batch(
        "INSERT INTO rubrics VALUES('r','R',NULL,'t','t');
 INSERT INTO rubric_versions VALUES('v','r',1,'R','draft','80',1,NULL,'t','t');
 INSERT INTO criteria VALUES('c','v','C',NULL,'deduction','0','100','100',NULL,1);
 INSERT INTO mistake_rules VALUES('m','c','M',NULL,'1',1);
 UPDATE rubric_versions SET status='published',published_at='t';",
    )
    .unwrap();
    for sql in [
        "UPDATE rubric_versions SET status='draft',published_at=NULL",
        "UPDATE criteria SET weight='1'",
        "DELETE FROM mistake_rules",
        "INSERT INTO grade_bands VALUES('b','v','A','0','100',1)",
    ] {
        assert!(
            c.execute(sql, [])
                .unwrap_err()
                .to_string()
                .contains("published")
        );
    }
}

/// Restore inserts children before parents with deferred foreign keys. Each
/// parent insert then searches its child columns, so an unindexed child column
/// makes restore quadratic. Every foreign key needs an index that starts with it.
#[test]
fn every_foreign_key_column_is_indexed() {
    let c = db::open(":memory:".as_ref()).unwrap();
    let tables: Vec<String> = c
        .prepare("SELECT name FROM sqlite_schema WHERE type='table' AND name NOT LIKE 'sqlite_%'")
        .unwrap()
        .query_map([], |r| r.get(0))
        .unwrap()
        .collect::<Result<_, _>>()
        .unwrap();
    let mut missing = Vec::new();
    for table in &tables {
        let fks: Vec<String> = c
            .prepare(&format!("SELECT \"from\" FROM pragma_foreign_key_list('{table}')"))
            .unwrap()
            .query_map([], |r| r.get(0))
            .unwrap()
            .collect::<Result<_, _>>()
            .unwrap();
        // First column of each index, plus the INTEGER/TEXT primary key column.
        let leading: Vec<String> = c
            .prepare(&format!(
                "SELECT ii.name FROM pragma_index_list('{table}') il, pragma_index_info(il.name) ii WHERE ii.seqno=0
                 UNION SELECT name FROM pragma_table_info('{table}') WHERE pk=1"
            ))
            .unwrap()
            .query_map([], |r| r.get(0))
            .unwrap()
            .collect::<Result<_, _>>()
            .unwrap();
        missing.extend(fks.into_iter().filter(|f| !leading.contains(f)).map(|f| format!("{table}.{f}")));
    }
    assert!(missing.is_empty(), "foreign key columns without index: {missing:?}");
}
