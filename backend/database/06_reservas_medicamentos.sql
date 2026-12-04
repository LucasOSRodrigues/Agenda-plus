-- 1. Ajustes na tabela Receita para permitir anexo na reserva sem consulta vinculada
ALTER TABLE Receita
    ALTER COLUMN idConsulta DROP NOT NULL,
    ALTER COLUMN dataValidade DROP NOT NULL;

-- 2. Sequences para chaves primárias de Reserva e Receita
CREATE SEQUENCE IF NOT EXISTS seq_reserva_numero START WITH 1;
CREATE SEQUENCE IF NOT EXISTS seq_receita_codigo START WITH 1;

SELECT setval('seq_reserva_numero', COALESCE((SELECT MAX(Numero) FROM Reserva), 0) + 1, false);
SELECT setval('seq_receita_codigo', COALESCE((SELECT MAX(Codigo) FROM Receita), 0) + 1, false);

ALTER TABLE Reserva ALTER COLUMN Numero SET DEFAULT nextval('seq_reserva_numero');
ALTER TABLE Receita ALTER COLUMN Codigo SET DEFAULT nextval('seq_receita_codigo');

-- 3. View de medicamentos disponíveis (reutiliza web_clinica)
CREATE OR REPLACE VIEW web_medicamento AS
SELECT
    d.cnpj,
    d.idmedicamento,
    d.quantidade,
    jsonb_build_object(
        'Código', m.id_medicamento,
        'Nome', m.nome,
        'Dosagem', m.dosagem,
        'ExigeReceita', m.exigereceita,
        'Clinica', wc.dados,
        'Quantidade', d.quantidade
    ) AS dados
FROM disponibiliza d
JOIN medicamento m ON m.id_medicamento = d.idmedicamento
JOIN web_clinica wc ON wc.cnpj = d.cnpj;

-- 4. View de reservas do paciente (mapeia status igual a web_solicitacao)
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
        'PossuiReceita', (rec.codigo IS NOT NULL)
    ) AS dados
FROM reserva r
JOIN medicamento m ON m.id_medicamento = r.idmedicamento
JOIN web_clinica wc ON wc.cnpj = r.cnpj
LEFT JOIN receita rec ON rec.numeroreserva = r.numero;