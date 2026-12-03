\encoding UTF8
BEGIN;

CREATE OR REPLACE VIEW web_medico AS
SELECT m.codigo, jsonb_build_object(
  'Código', m.codigo, 'Nome', u.nome, 'CRM', m.crm::text, 'UFCRM', m.uf_crm,
  'Especialidade', COALESCE((
    SELECT min(e.nome) FROM medico_possui_especialidade me
    JOIN especialidade e ON e.id_especialidade = me.idespecialidade WHERE me.codmedico = m.codigo
  ), '')
) AS dados
FROM medico m JOIN usuario u USING (codigo);

CREATE OR REPLACE VIEW web_clinica AS
SELECT c.cnpj, jsonb_build_object(
  'CNPJ', c.cnpj, 'Nome', c.nome, 'Endereço', jsonb_build_object(
    'Logradouro', c.logradouro, 'Número', c.numero::text, 'Bairro', c.bairro, 'Cidade', c.cidade
  ), 'E-mail', ARRAY(SELECT email FROM clinica_email ce WHERE ce.cnpj = c.cnpj ORDER BY email)
) AS dados
FROM clinica c;

CREATE OR REPLACE VIEW web_horario AS
SELECT h.*, jsonb_build_object(
  'Médico', m.dados, 'Clinica', c.dados, 'Data', to_char(h.datahorario, 'YYYY-MM-DD'),
  'HoraInicio', to_char(h.horainicio, 'HH24:MI'), 'HoraFim', to_char(h.horafim, 'HH24:MI'),
  'Status', h.status
) AS dados
FROM horario h JOIN web_medico m ON m.codigo = h.codmedico JOIN web_clinica c USING (cnpj);

CREATE OR REPLACE VIEW web_solicitacao AS
SELECT s.*, (h.dados - 'Status') || jsonb_build_object(
  'Código', s.idsolicitacao, 'Paciente', jsonb_build_object('Código', s.codpaciente),
  'DataSolicitacao', to_char(s.datasolicitacao, 'YYYY-MM-DD') || 'T00:00:00.000Z',
  'Status', CASE s.status WHEN 'Em Analise' THEN 'Pendente'
                         WHEN 'Aprovado' THEN 'Confirmada' ELSE 'Recusada' END,
  'Justificativa', COALESCE(s.justificativarecusa, '')
) AS dados, u.nome AS nomepaciente
FROM solicitacao_agendamento s
JOIN usuario u ON u.codigo = s.codpaciente
JOIN web_horario h ON (h.codmedico, h.datahorario, h.horainicio) =
                     (s.codmedicohorario, s.datahorario, s.horainiciohorario);

COMMIT;
