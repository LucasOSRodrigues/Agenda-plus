BEGIN;

CREATE SEQUENCE solicitacao_web_seq OWNED BY solicitacao_agendamento.idsolicitacao;
SELECT setval('solicitacao_web_seq', COALESCE(MAX(idsolicitacao), 0) + 1, false)
FROM solicitacao_agendamento;
ALTER TABLE solicitacao_agendamento
  ALTER COLUMN idsolicitacao SET DEFAULT nextval('solicitacao_web_seq'),
  ALTER COLUMN datasolicitacao SET DEFAULT CURRENT_DATE;

COMMIT;

\ir 05_views_agendamentos.sql
