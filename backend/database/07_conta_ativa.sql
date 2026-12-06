-- H01: contas inativas não podem entrar no sistema.
-- Rode uma vez em cada banco (de preferência ANTES de subir o backend novo, que consulta usuario.ativo).
-- Para desativar uma conta:  UPDATE usuario SET ativo = false WHERE cpf = '00000000000';
-- A sessão aberta de uma conta desativada deixa de valer na próxima requisição.
BEGIN;

ALTER TABLE usuario ADD COLUMN IF NOT EXISTS ativo boolean NOT NULL DEFAULT true;

COMMIT;
