--PARTE 1 - TABELAS
-- 1. Usuario
CREATE TABLE Usuario (
    Codigo           INTEGER      NOT NULL,
    Nome             VARCHAR(100) NOT NULL,
    Senha            VARCHAR(255) NOT NULL,
    DataNascimento   DATE         NOT NULL,
    Telefone         VARCHAR(20)  NOT NULL,
    Email            VARCHAR(100) NOT NULL,
    codAdministrador INTEGER      NOT NULL,

    CONSTRAINT pk_usuario PRIMARY KEY (Codigo),
    CONSTRAINT uq_usuario_email UNIQUE (Email)
);

-- 2. Medico
CREATE TABLE Medico (
    Codigo        INTEGER      NOT NULL,
    CRM           INTEGER      NOT NULL,
    UF_CRM        CHAR(2)      NOT NULL,

    CONSTRAINT pk_medico PRIMARY KEY (Codigo),
    CONSTRAINT uq_medico_crm_uf UNIQUE (CRM, UF_CRM),
    CONSTRAINT ck_medico_uf_crm CHECK (
        UF_CRM IN (
            'AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF',
            'ES', 'GO', 'MA', 'MT', 'MS', 'MG', 'PA',
            'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS',
            'RO', 'RR', 'SC', 'SP', 'SE', 'TO'
        )
    )
);

-- 3. Administrador
CREATE TABLE Administrador (
    Codigo INTEGER NOT NULL,

    CONSTRAINT pk_administrador PRIMARY KEY (Codigo)
);

-- 4. Secretario
CREATE TABLE Secretario (
    Codigo  INTEGER        NOT NULL,
    Salario NUMERIC(10, 2) NOT NULL,

    CONSTRAINT pk_secretario PRIMARY KEY (Codigo),
    CONSTRAINT ck_secretario_salario CHECK (Salario >= 0)
);

-- 5. Paciente
CREATE TABLE Paciente (
    Codigo                 INTEGER  NOT NULL,
    numCartaoNacionalSaude CHAR(15) NOT NULL,

    CONSTRAINT pk_paciente PRIMARY KEY (Codigo),
    CONSTRAINT uq_paciente_cns UNIQUE (numCartaoNacionalSaude)
);

-- 6. Clinica
CREATE TABLE Clinica (
    CNPJ       CHAR(14)     NOT NULL,
    Nome       VARCHAR(100) NOT NULL,
    Logradouro VARCHAR(150) NOT NULL,
    Numero     INTEGER      NOT NULL,
    Bairro     VARCHAR(100) NOT NULL,
    Cidade     VARCHAR(100) NOT NULL,

    CONSTRAINT pk_clinica PRIMARY KEY (CNPJ)
);

-- 7. Clinica_Email
CREATE TABLE Clinica_Email (
    CNPJ  CHAR(14)     NOT NULL,
    Email VARCHAR(100) NOT NULL,

    CONSTRAINT pk_clinica_email PRIMARY KEY (CNPJ, Email)
);

-- 8. Medicamento
CREATE TABLE Medicamento (
    ID_Medicamento INTEGER        NOT NULL,
    Nome           VARCHAR(100)   NOT NULL,
    Dosagem        NUMERIC(10, 2) NOT NULL,
    exigeReceita   BOOLEAN        NOT NULL,

    CONSTRAINT pk_medicamento PRIMARY KEY (ID_Medicamento)
);

-- 9. Reserva
CREATE TABLE Reserva (
    Numero               INTEGER     NOT NULL,
    quantidadeSolicitada INTEGER     NOT NULL,
    Status               VARCHAR(20) NOT NULL,
    dataReserva          DATE        NOT NULL,
    codPaciente          INTEGER     NOT NULL,
    codSecretario        INTEGER,
    CNPJ                 CHAR(14)    NOT NULL,
    idMedicamento        INTEGER     NOT NULL,

    CONSTRAINT pk_reserva PRIMARY KEY (Numero),
    CONSTRAINT ck_reserva_quantidade CHECK (quantidadeSolicitada > 0),
    CONSTRAINT ck_reserva_status CHECK (Status IN ('Aprovado', 'Em Analise', 'Negado'))
);

-- 10. Receita
CREATE TABLE Receita (
    Codigo               INTEGER      NOT NULL,
    arquivoAnexado       BYTEA,
    dataValidade         DATE         NOT NULL,
    numeroReserva        INTEGER      NOT NULL,
    idConsulta           INTEGER      NOT NULL,

    CONSTRAINT pk_receita PRIMARY KEY (Codigo),
    CONSTRAINT uq_receita_reserva UNIQUE (numeroReserva)
);

-- 11. Solicitacao_Agendamento
CREATE TABLE Solicitacao_Agendamento (
    idSolicitacao       INTEGER      NOT NULL,
    tipoAtendimento     VARCHAR(20)  NOT NULL,
    Status              VARCHAR(20)  NOT NULL,
    dataSolicitacao     DATE         NOT NULL,
    justificativaRecusa VARCHAR(500),
    codPaciente         INTEGER      NOT NULL,
    codSecretario       INTEGER,
    codMedicoHorario    INTEGER      NOT NULL,
    dataHorario         DATE         NOT NULL,
    horaInicioHorario   TIME         NOT NULL,

    CONSTRAINT pk_solicitacao PRIMARY KEY (idSolicitacao),
    CONSTRAINT ck_solicitacao_tipo_atendimento CHECK (tipoAtendimento IN ('Remoto', 'Presencial')),
    CONSTRAINT ck_solicitacao_status CHECK (Status IN ('Aprovado', 'Em Analise', 'Negado', 'Remarcado'))
);

-- 12. Consulta
CREATE TABLE Consulta (
    idConsulta    INTEGER     NOT NULL,
    Status        VARCHAR(20) NOT NULL,
    Observacoes   VARCHAR(1000),
    idSolicitacao INTEGER     NOT NULL,
    codMedico     INTEGER     NOT NULL,

    CONSTRAINT pk_consulta PRIMARY KEY (idConsulta),
    CONSTRAINT uq_consulta_solicitacao UNIQUE (idSolicitacao)
);

-- 13. Medico_Trabalha_Clinica
CREATE TABLE Medico_Trabalha_Clinica (
    codMedico  INTEGER  NOT NULL,
    CNPJ       CHAR(14) NOT NULL,
    dataComeco DATE     NOT NULL,
    dataFim    DATE,

    CONSTRAINT pk_medico_trabalha_clinica PRIMARY KEY (codMedico, CNPJ),
    CONSTRAINT ck_medico_trabalha_datas CHECK (dataFim >= dataComeco)
);

-- 14. Administrador_Trabalha_Clinica
CREATE TABLE Administrador_Trabalha_Clinica (
    codAdministrador INTEGER  NOT NULL,
    CNPJ             CHAR(14) NOT NULL,
    dataComeco       DATE     NOT NULL,
    dataFim          DATE,

    CONSTRAINT pk_administrador_trabalha_clinica PRIMARY KEY (codAdministrador, CNPJ),
    CONSTRAINT ck_administrador_trabalha_datas CHECK (dataFim >= dataComeco)
);

-- 15. Secretario_Trabalha_Clinica
CREATE TABLE Secretario_Trabalha_Clinica (
    codSecretario INTEGER  NOT NULL,
    CNPJ          CHAR(14) NOT NULL,
    dataComeco    DATE     NOT NULL,
    dataFim       DATE,

    CONSTRAINT pk_secretario_trabalha_clinica PRIMARY KEY (codSecretario, CNPJ),
    CONSTRAINT ck_secretario_trabalha_datas CHECK (dataFim >= dataComeco)
);

-- 16. Disponibiliza
CREATE TABLE Disponibiliza (
    CNPJ          CHAR(14) NOT NULL,
    idMedicamento INTEGER  NOT NULL,
    Quantidade    INTEGER  NOT NULL,

    CONSTRAINT pk_disponibiliza PRIMARY KEY (CNPJ, idMedicamento),
    CONSTRAINT ck_disponibiliza_quantidade CHECK (Quantidade >= 0)
);

-- 17. Horario
CREATE TABLE Horario (
    codMedico   INTEGER     NOT NULL,
    dataHorario DATE        NOT NULL,
    horaInicio  TIME        NOT NULL,
    horaFim     TIME        NOT NULL,
    Status      VARCHAR(20) NOT NULL,
    CNPJ        CHAR(14)    NOT NULL,

    CONSTRAINT pk_horario PRIMARY KEY (codMedico, dataHorario, horaInicio),
    CONSTRAINT ck_horario_horas CHECK (horaFim > horaInicio)
);

-- 18. Especialidade
CREATE TABLE Especialidade (
    ID_Especialidade INTEGER      NOT NULL,
    Nome             VARCHAR(100) NOT NULL,

    CONSTRAINT pk_especialidade PRIMARY KEY (ID_Especialidade),
    CONSTRAINT uq_especialidade_nome UNIQUE (Nome)
);

-- 19. Medico_Possui_Especialidade
CREATE TABLE Medico_Possui_Especialidade (
    codMedico       INTEGER NOT NULL,
    idEspecialidade INTEGER NOT NULL,

    CONSTRAINT pk_medico_possui_especialidade PRIMARY KEY (codMedico, idEspecialidade)
);

-- PARTE 2 - INTEGRIDADE REFERENCIAL

-- 1. Usuario
ALTER TABLE Usuario
    ADD CONSTRAINT fk_usuario_administrador
    FOREIGN KEY (codAdministrador) REFERENCES Administrador (Codigo)
    ON DELETE RESTRICT
    DEFERRABLE INITIALLY DEFERRED;

-- 2. Medico
ALTER TABLE Medico
    ADD CONSTRAINT fk_medico_usuario
    FOREIGN KEY (Codigo) REFERENCES Usuario (Codigo)
    ON DELETE CASCADE;

-- 3. Administrador
ALTER TABLE Administrador
    ADD CONSTRAINT fk_administrador_usuario
    FOREIGN KEY (Codigo) REFERENCES Usuario (Codigo)
    ON DELETE CASCADE;

-- 4. Secretario
ALTER TABLE Secretario
    ADD CONSTRAINT fk_secretario_usuario
    FOREIGN KEY (Codigo) REFERENCES Usuario (Codigo)
    ON DELETE CASCADE;

-- 5. Paciente
ALTER TABLE Paciente
    ADD CONSTRAINT fk_paciente_usuario
    FOREIGN KEY (Codigo) REFERENCES Usuario (Codigo)
    ON DELETE CASCADE;

-- 7. Clinica_Email
ALTER TABLE Clinica_Email
    ADD CONSTRAINT fk_clinica_email_clinica
    FOREIGN KEY (CNPJ) REFERENCES Clinica (CNPJ)
    ON DELETE RESTRICT;

-- 9. Reserva
ALTER TABLE Reserva
    ADD CONSTRAINT fk_reserva_paciente
    FOREIGN KEY (codPaciente) REFERENCES Paciente (Codigo)
    ON DELETE RESTRICT;

ALTER TABLE Reserva
    ADD CONSTRAINT fk_reserva_secretario
    FOREIGN KEY (codSecretario) REFERENCES Secretario (Codigo)
    ON DELETE SET NULL;

ALTER TABLE Reserva
    ADD CONSTRAINT fk_reserva_disponibiliza
    FOREIGN KEY (CNPJ, idMedicamento) REFERENCES Disponibiliza (CNPJ, idMedicamento)
    ON DELETE RESTRICT;

-- 10. Receita
ALTER TABLE Receita
    ADD CONSTRAINT fk_receita_consulta
    FOREIGN KEY (idConsulta) REFERENCES Consulta (idConsulta)
    ON DELETE CASCADE;

ALTER TABLE Receita
    ADD CONSTRAINT fk_receita_reserva
    FOREIGN KEY (numeroReserva) REFERENCES Reserva (Numero)
    ON DELETE CASCADE;

-- 11. Solicitacao_Agendamento
ALTER TABLE Solicitacao_Agendamento
    ADD CONSTRAINT fk_solicitacao_paciente
    FOREIGN KEY (codPaciente) REFERENCES Paciente (Codigo)
    ON DELETE RESTRICT;

ALTER TABLE Solicitacao_Agendamento
    ADD CONSTRAINT fk_solicitacao_secretario
    FOREIGN KEY (codSecretario) REFERENCES Secretario (Codigo)
    ON DELETE SET NULL;

ALTER TABLE Solicitacao_Agendamento
    ADD CONSTRAINT fk_solicitacao_horario
    FOREIGN KEY (codMedicoHorario, dataHorario, horaInicioHorario)
    REFERENCES Horario (codMedico, dataHorario, horaInicio)
    ON DELETE RESTRICT;

-- 12. Consulta
ALTER TABLE Consulta
    ADD CONSTRAINT fk_consulta_solicitacao
    FOREIGN KEY (idSolicitacao) REFERENCES Solicitacao_Agendamento (idSolicitacao)
    ON DELETE RESTRICT;

ALTER TABLE Consulta
    ADD CONSTRAINT fk_consulta_medico
    FOREIGN KEY (codMedico) REFERENCES Medico (Codigo)
    ON DELETE RESTRICT;

-- 13. Medico_Trabalha_Clinica
ALTER TABLE Medico_Trabalha_Clinica
    ADD CONSTRAINT fk_medico_trabalha_medico
    FOREIGN KEY (codMedico) REFERENCES Medico (Codigo)
    ON DELETE CASCADE;

ALTER TABLE Medico_Trabalha_Clinica
    ADD CONSTRAINT fk_medico_trabalha_clinica
    FOREIGN KEY (CNPJ) REFERENCES Clinica (CNPJ)
    ON DELETE CASCADE;

-- 14. Administrador_Trabalha_Clinica
ALTER TABLE Administrador_Trabalha_Clinica
    ADD CONSTRAINT fk_administrador_trabalha_administrador
    FOREIGN KEY (codAdministrador) REFERENCES Administrador (Codigo)
    ON DELETE CASCADE;

ALTER TABLE Administrador_Trabalha_Clinica
    ADD CONSTRAINT fk_administrador_trabalha_clinica
    FOREIGN KEY (CNPJ) REFERENCES Clinica (CNPJ)
    ON DELETE CASCADE;

-- 15. Secretario_Trabalha_Clinica
ALTER TABLE Secretario_Trabalha_Clinica
    ADD CONSTRAINT fk_secretario_trabalha_secretario
    FOREIGN KEY (codSecretario) REFERENCES Secretario (Codigo)
    ON DELETE CASCADE;

ALTER TABLE Secretario_Trabalha_Clinica
    ADD CONSTRAINT fk_secretario_trabalha_clinica
    FOREIGN KEY (CNPJ) REFERENCES Clinica (CNPJ)
    ON DELETE CASCADE;

-- 16. Disponibiliza
ALTER TABLE Disponibiliza
    ADD CONSTRAINT fk_disponibiliza_clinica
    FOREIGN KEY (CNPJ) REFERENCES Clinica (CNPJ)
    ON DELETE RESTRICT;

ALTER TABLE Disponibiliza
    ADD CONSTRAINT fk_disponibiliza_medicamento
    FOREIGN KEY (idMedicamento) REFERENCES Medicamento (ID_Medicamento)
    ON DELETE RESTRICT;

-- 17. Horario
ALTER TABLE Horario
    ADD CONSTRAINT fk_horario_medico
    FOREIGN KEY (codMedico) REFERENCES Medico (Codigo)
    ON DELETE RESTRICT;

ALTER TABLE Horario
    ADD CONSTRAINT fk_horario_clinica
    FOREIGN KEY (CNPJ) REFERENCES Clinica (CNPJ)
    ON DELETE RESTRICT;

-- 19. Medico_Possui_Especialidade
ALTER TABLE Medico_Possui_Especialidade
    ADD CONSTRAINT fk_medico_possui_medico
    FOREIGN KEY (codMedico) REFERENCES Medico (Codigo)
    ON DELETE CASCADE;

ALTER TABLE Medico_Possui_Especialidade
    ADD CONSTRAINT fk_medico_possui_especialidade
    FOREIGN KEY (idEspecialidade) REFERENCES Especialidade (ID_Especialidade)
    ON DELETE RESTRICT;
