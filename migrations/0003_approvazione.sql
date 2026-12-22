-- Approvazione a quattro occhi: chi manda in approvazione e chi approva.
ALTER TABLE contenuti ADD COLUMN mandato_da INTEGER;
ALTER TABLE contenuti ADD COLUMN approvato_da INTEGER;
