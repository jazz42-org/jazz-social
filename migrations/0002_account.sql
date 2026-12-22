-- Più account per lo stesso social: gli id dei canali di Postiz scelti per il post (vuoto = l'unico account collegato).
ALTER TABLE contenuti ADD COLUMN account TEXT NOT NULL DEFAULT '[]';
