import { randomBytes, randomInt } from 'node:crypto';
import { banco } from '../src/database.js';
import { gerarHashSenha } from '../src/senhas.js';
import { cpfValido } from '../src/validacoes.js';

async function criarDadosDeTeste() {
  const url = process.env.DATABASE_URL;
  if (!banco || !url || !['localhost', '127.0.0.1', '[::1]'].includes(new URL(url).hostname)) {
    throw new Error('Configure DATABASE_URL para um banco local de desenvolvimento.');
  }

  const somenteAdministrador = process.argv.includes('--administrador');
  const senha = randomBytes(18).toString('base64url');
  const baseCpf = String(randomInt(100_000_000, 1_000_000_000));
  const cpf = Array.from({ length: 100 }, (_, i) => baseCpf + String(i).padStart(2, '0')).find(cpfValido);
  const client = await banco.connect();
  try {
    await client.query('BEGIN');
    if (somenteAdministrador) {
      const { rows: [usuario] } = await client.query<{ codigo: number }>(
        `INSERT INTO usuario (nome, cpf, email, telefone, datanascimento, senha)
         VALUES ('Administrador de teste', $1, 'administrador@agenda.example', '31999990002', '1990-01-01', $2)
         RETURNING codigo`,
        [cpf, gerarHashSenha(senha)],
      );
      await client.query('INSERT INTO administrador (codigo) VALUES ($1)', [usuario.codigo]);
      await client.query('COMMIT');
      console.log('Administrador de teste criado.');
      console.log('CPF:', cpf);
      console.log('Senha:', senha);
      return;
    }

    const { rows: [secretario] } = await client.query<{ codigo: number }>(
      `INSERT INTO usuario (nome, cpf, email, telefone, datanascimento, senha)
       VALUES ('Secretaria de teste', $1, 'secretaria@agenda.example', '31999990000', '1990-01-01', $2)
       RETURNING codigo`,
      [cpf, gerarHashSenha(senha)],
    );
    await client.query('INSERT INTO secretario (codigo, salario) VALUES ($1, 0)', [secretario.codigo]);

    const { rows: [medico] } = await client.query<{ codigo: number }>(
      `INSERT INTO usuario (nome, email, telefone, datanascimento, senha)
       VALUES ('Médico de teste', 'medico@agenda.example', '31999990001', '1990-01-01', $1)
       RETURNING codigo`,
      [gerarHashSenha(randomBytes(32).toString('hex'))],
    );
    await client.query("INSERT INTO medico (codigo, crm, uf_crm) VALUES ($1, 999999999, 'MG')", [medico.codigo]);
    await client.query(
      `INSERT INTO clinica (cnpj, nome, logradouro, numero, bairro, cidade)
       VALUES ('00000000000000', 'Clínica de teste', 'Rua de teste', 1, 'Centro', 'Ouro Preto')`,
    );
    await client.query(
      `INSERT INTO horario (codmedico, datahorario, horainicio, horafim, status, cnpj)
       VALUES ($1, (now() AT TIME ZONE 'America/Sao_Paulo')::date + 7,
               '10:00', '10:30', 'Liberado', '00000000000000')`,
      [medico.codigo],
    );
    await client.query('COMMIT');
    console.log('Dados de demonstração criados. Use este acesso local para a secretaria.');
    console.log('CPF:', cpf);
    console.log('Senha:', senha);
  } catch (erro) {
    await client.query('ROLLBACK');
    throw erro;
  } finally {
    client.release();
    await banco.end();
  }
}

criarDadosDeTeste().catch((erro: { code?: string; message: string }) => {
  console.error(erro.code === '23505'
    ? 'Já existe um registro com os dados de teste. A operação foi desfeita.'
    : `Não foi possível preparar os dados de teste (${erro.code ?? erro.message}).`);
  process.exitCode = 1;
});
