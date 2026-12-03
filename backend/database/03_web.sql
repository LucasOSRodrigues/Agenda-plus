BEGIN;

-- Cadastros feitos pelo paciente não são atribuídos a um administrador.
ALTER TABLE usuario ALTER COLUMN codadministrador DROP NOT NULL;
ALTER TABLE usuario ADD COLUMN cpf varchar(11) CHECK (cpf ~ '^[0-9]{11}$');
ALTER TABLE usuario ADD CONSTRAINT uq_usuario_cpf UNIQUE (cpf);
CREATE UNIQUE INDEX uq_usuario_email_normalizado ON usuario (lower(email));

CREATE SEQUENCE usuario_codigo_web_seq OWNED BY usuario.codigo;
SELECT setval('usuario_codigo_web_seq', COALESCE(MAX(codigo), 0) + 1, false)
FROM usuario;
ALTER TABLE usuario ALTER COLUMN codigo SET DEFAULT nextval('usuario_codigo_web_seq');

CREATE TABLE sessao_web (
    token_hash char(64) PRIMARY KEY,
    codusuario integer NOT NULL REFERENCES usuario(codigo) ON DELETE CASCADE,
    expira_em timestamptz NOT NULL
);
CREATE INDEX ix_sessao_web_expira_em ON sessao_web (expira_em);

COMMIT;
