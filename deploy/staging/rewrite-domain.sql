-- 可选：把库里指向生产域名的地址改成测试域名。
-- 由 sync-inner.sh 执行，前提是 .env 里 REWRITE_UPLOAD_DOMAIN=1，并且生产的上传文件目录已经拷到测试环境。
--
-- 对当前库里所有字符类列做字面替换：@prod_domain → @staging_domain。
-- 依赖两个会话变量（sync-inner.sh 注入）：@prod_domain、@staging_domain

SET @prod_domain = TRIM(TRAILING '/' FROM COALESCE(@prod_domain, ''));
SET @staging_domain = TRIM(TRAILING '/' FROM COALESCE(@staging_domain, ''));

-- 变量自检：为空时让语句报错（子查询返回多行）
SET @guard := IF(
  @prod_domain = '' OR @staging_domain = '' OR @prod_domain = @staging_domain,
  (SELECT table_name FROM information_schema.tables),
  0
);

DROP PROCEDURE IF EXISTS rewrite_domain;

DELIMITER $$
CREATE PROCEDURE rewrite_domain()
BEGIN
  DECLARE done INT DEFAULT 0;
  DECLARE tbl VARCHAR(128);
  DECLARE col VARCHAR(128);
  DECLARE cur CURSOR FOR
    SELECT table_name, column_name
    FROM information_schema.columns
    WHERE table_schema = DATABASE()
      AND data_type IN ('char', 'varchar', 'tinytext', 'text', 'mediumtext', 'longtext', 'json')
    ORDER BY table_name, ordinal_position;
  DECLARE CONTINUE HANDLER FOR NOT FOUND SET done = 1;

  OPEN cur;
  read_loop: LOOP
    FETCH cur INTO tbl, col;
    IF done THEN
      LEAVE read_loop;
    END IF;
    SET @sql = CONCAT(
      'UPDATE `', tbl, '` SET `', col, '` = REPLACE(`', col, '`, @prod_domain, @staging_domain) ',
      'WHERE `', col, '` LIKE CONCAT(''%'', @prod_domain, ''%'')'
    );
    PREPARE st FROM @sql;
    EXECUTE st;
    DEALLOCATE PREPARE st;
  END LOOP;
  CLOSE cur;
END$$
DELIMITER ;

CALL rewrite_domain();
DROP PROCEDURE IF EXISTS rewrite_domain;
