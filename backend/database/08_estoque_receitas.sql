-- H11: a secretária cadastra medicamentos, atualiza o estoque e aprova ou recusa reservas.
-- Rode uma vez em cada banco, depois do 07_conta_ativa.sql.
\encoding UTF8
BEGIN;

-- Medicamento usava códigos manuais; o cadastro pela web precisa de uma sequência.
CREATE SEQUENCE IF NOT EXISTS seq_medicamento_id OWNED BY medicamento.id_medicamento;
SELECT setval('seq_medicamento_id', COALESCE((SELECT MAX(id_medicamento) FROM medicamento), 0) + 1, false);
ALTER TABLE medicamento ALTER COLUMN id_medicamento SET DEFAULT nextval('seq_medicamento_id');

-- O mesmo medicamento (nome + dosagem) não é cadastrado duas vezes: outra clínica reaproveita o registro.
-- Se esta linha falhar, o banco já tem medicamentos repetidos: junte-os antes de rodar de novo.
CREATE UNIQUE INDEX IF NOT EXISTS uq_medicamento_nome_dosagem ON medicamento (lower(nome), dosagem);

-- Motivo da recusa, que aparece para o paciente (igual à solicitação de consulta).
ALTER TABLE reserva ADD COLUMN IF NOT EXISTS justificativarecusa varchar(500);

-- A view do paciente passa a trazer a justificativa e a validade da receita.
CREATE OR REPLACE VIEW web_reserva AS
SELECT
    r.numero,
    r.codpaciente,
    r.datareserva,
    jsonb_build_object(
        'Número', r.numero,
        'Medicamento', jsonb_build_object(
            'Código', m.id_medicamento,
            'Nome', m.nome,
            'Dosagem', m.dosagem,
            'ExigeReceita', m.exigereceita
        ),
        'Clinica', wc.dados,
        'Paciente', jsonb_build_object('Código', r.codpaciente),
        'QuantidadeSolicitada', r.quantidadesolicitada,
        'DataReserva', to_char(r.datareserva, 'YYYY-MM-DD'),
        'Status', CASE r.status
            WHEN 'Em Analise' THEN 'Pendente'
            WHEN 'Aprovado' THEN 'Confirmada'
            WHEN 'Negado' THEN 'Recusada'
        END,
        'PossuiReceita', (rec.codigo IS NOT NULL),
        'DataValidadeReceita', to_char(rec.datavalidade, 'YYYY-MM-DD'),
        'Justificativa', COALESCE(r.justificativarecusa, '')
    ) AS dados
FROM reserva r
JOIN medicamento m ON m.id_medicamento = r.idmedicamento
JOIN web_clinica wc ON wc.cnpj = r.cnpj
LEFT JOIN receita rec ON rec.numeroreserva = r.numero;

COMMIT;
