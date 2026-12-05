\encoding UTF8
-- Instâncias para a consulta de horários (H03)
-- Os horários são das duas semanas seguintes ao dia em que o script roda,
-- de segunda a sexta, assim nunca ficam todos no passado

BEGIN;

-- Clinica e o atributo multivalorado E-mail
INSERT INTO clinica (cnpj, nome, logradouro, numero, bairro, cidade) VALUES
  ('11222333000181', 'Clínica Centro', 'Rua São José', 120, 'Centro', 'Ouro Preto'),
  ('44555666000172', 'Clínica Bauxita', 'Rua Quatro', 45, 'Bauxita', 'Ouro Preto')
ON CONFLICT (cnpj) DO NOTHING;

INSERT INTO clinica_email (cnpj, email) VALUES
  ('11222333000181', 'contato.clinicacentro@gmail.com'),
  ('44555666000172', 'contato1.clinicabauxita@gmail.com'),
  ('44555666000172', 'contato2.clinicabauxita@gmail.com')
ON CONFLICT DO NOTHING;

-- Especialidade
INSERT INTO especialidade (id_especialidade, nome)
SELECT (SELECT COALESCE(MAX(id_especialidade), 0) FROM especialidade) + ROW_NUMBER() OVER (), nova.nome
FROM (VALUES ('Clínica Geral'), ('Cardiologia'), ('Pediatria')) AS nova (nome)
WHERE NOT EXISTS (SELECT 1 FROM especialidade e WHERE e.nome = nova.nome);

-- Médico (subclasse de Usuário), identificado pelo CRM + UF
CREATE TEMP TABLE medico_instancia (nome, email, telefone, nascimento, crm, uf_crm, especialidade)
ON COMMIT DROP AS VALUES
  ('Ana Paula Ribeiro', 'ana.ribeiro@gmail.com', '31988880001', '1980-03-12', 45821, 'MG', 'Clínica Geral'),
  ('Carlos Eduardo Lima', 'carlos.lima@gmail.com', '31988880002', '1975-07-25', 38107, 'MG', 'Cardiologia'),
  ('Fernanda Costa', 'fernanda.costa@gmail.com', '31988880003', '1986-11-03', 51234, 'MG', 'Pediatria'),
  ('Rodrigo Almeida', 'rodrigo.almeida@gmail.com', '11988880004', '1979-01-18', 29876, 'SP', 'Clínica Geral');

WITH novos AS (
  INSERT INTO usuario (nome, email, telefone, datanascimento, senha)
  SELECT me.nome, me.email, me.telefone, me.nascimento::date, 'sem-acesso'
  FROM medico_instancia me
  WHERE NOT EXISTS (SELECT 1 FROM medico m WHERE m.crm = me.crm AND m.uf_crm = me.uf_crm)
  RETURNING codigo, email
)
INSERT INTO medico (codigo, crm, uf_crm)
SELECT novos.codigo, me.crm, me.uf_crm
FROM novos JOIN medico_instancia me USING (email);

INSERT INTO medico_possui_especialidade (codmedico, idespecialidade)
SELECT m.codigo, e.id_especialidade
FROM medico_instancia me
JOIN medico m ON m.crm = me.crm AND m.uf_crm = me.uf_crm
JOIN especialidade e ON e.nome = me.especialidade
ON CONFLICT DO NOTHING;

-- Agenda da semana de cada médico, na clínica que fornece o horário
-- dias: 1 = segunda, 2 = terça, 3 = quarta, 4 = quinta, 5 = sexta
-- As consultas começam em "inicio" e vão até "fim", uma depois da outra
CREATE TEMP TABLE agenda (crm, uf_crm, cnpj, dias, inicio, fim, duracao)
ON COMMIT DROP AS VALUES
  (45821, 'MG', '11222333000181', '{1,3,5}'::int[], '08:00'::time, '10:00'::time, '30 minutes'::interval),
  (45821, 'MG', '11222333000181', '{1,3,5}'::int[], '14:00'::time, '15:00'::time, '30 minutes'::interval),
  (38107, 'MG', '11222333000181', '{2,4}'::int[],   '10:00'::time, '12:00'::time, '40 minutes'::interval),
  (38107, 'MG', '11222333000181', '{2,4}'::int[],   '15:00'::time, '16:20'::time, '40 minutes'::interval),
  (51234, 'MG', '44555666000172', '{1,2,3,4,5}'::int[], '08:00'::time, '09:00'::time, '30 minutes'::interval),
  (51234, 'MG', '44555666000172', '{1,2,3,4,5}'::int[], '13:00'::time, '14:00'::time, '30 minutes'::interval),
  (29876, 'SP', '44555666000172', '{2,3,4}'::int[], '09:00'::time, '10:00'::time, '30 minutes'::interval),
  (29876, 'SP', '44555666000172', '{2,3,4}'::int[], '16:00'::time, '17:00'::time, '30 minutes'::interval);

-- Horários que não estão livres. Todos os outros ficam Liberado
CREATE TEMP TABLE horario_ocupado (crm, uf_crm, dia, inicio, status)
ON COMMIT DROP AS VALUES
  (45821, 'MG', 3, '08:30'::time, 'Reservado'),
  (38107, 'MG', 4, '10:00'::time, 'Reservado'),
  (51234, 'MG', 2, '08:00'::time, 'Reservado'),
  (29876, 'SP', 4, '16:00'::time, 'Reservado'),
  (45821, 'MG', 5, '14:00'::time, 'Bloqueado'),
  (45821, 'MG', 5, '14:30'::time, 'Bloqueado'),
  (51234, 'MG', 2, '13:00'::time, 'Bloqueado'),
  (51234, 'MG', 2, '13:30'::time, 'Bloqueado');

-- Horário (entidade fraca de Médico)
-- CNPJ: clínica que fornece o horário, pelo relacionamento "Fornece"
INSERT INTO horario (codmedico, datahorario, horainicio, horafim, status, cnpj)
SELECT m.codigo, d.dia::date, c.inicio::time, (c.inicio + a.duracao)::time,
       COALESCE(o.status, 'Liberado'), a.cnpj
FROM agenda a
JOIN medico m ON m.crm = a.crm AND m.uf_crm = a.uf_crm
CROSS JOIN generate_series(
  date_trunc('day', now() AT TIME ZONE 'America/Sao_Paulo') + interval '1 day',
  date_trunc('day', now() AT TIME ZONE 'America/Sao_Paulo') + interval '14 days',
  interval '1 day') AS d (dia)
CROSS JOIN LATERAL generate_series(d.dia + a.inicio, d.dia + a.fim - a.duracao, a.duracao) AS c (inicio)
LEFT JOIN horario_ocupado o
  ON o.crm = a.crm AND o.uf_crm = a.uf_crm
  AND o.dia = extract(isodow FROM d.dia) AND o.inicio = c.inicio::time
WHERE extract(isodow FROM d.dia) = ANY (a.dias)
ON CONFLICT (codmedico, datahorario, horainicio) DO NOTHING;

COMMIT;
