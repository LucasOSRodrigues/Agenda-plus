import { banco, transacao } from '../src/database.js';
import { gerarHashSenha, verificarSenha } from '../src/senhas.js';

const contas = [
  { papel: 'paciente', cpf: '52998224725', senha: '12345678', nome: 'Junin Picanha' },
  { papel: 'secretario', cpf: '26629307305', senha: 'WilA1xT01lj8_rlz80eIkrBB', nome: 'Secretaria de teste' },
  { papel: 'administrador', cpf: '65703238064', senha: 'RrknJk9BwSQGDPPtCRGEgFo8', nome: 'Administrador de teste' },
  { papel: 'medico', cpf: '12345678909', senha: '87654321', nome: 'Medico 1' },
] as const;

async function criarContas() {
  const url = process.env.DATABASE_URL;
  if (!banco || !url || process.env.NODE_ENV === 'production' ||
      !['localhost', '127.0.0.1', '[::1]'].includes(new URL(url).hostname)) {
    throw new Error('Use um PostgreSQL local de desenvolvimento.');
  }

  await transacao(banco, async (client) => {
    for (const conta of contas) {
      const { rows: [existente] } = await client.query<{ senha: string; papel: boolean }>(
        `SELECT u.senha, r.codigo IS NOT NULL AS papel FROM usuario u
         LEFT JOIN ${conta.papel} r ON r.codigo = u.codigo WHERE u.cpf = $1`,
        [conta.cpf],
      );
      if (existente) {
        if (!existente.papel || !verificarSenha(conta.senha, existente.senha)) {
          throw new Error(`Já existe uma conta diferente com o CPF de teste ${conta.cpf}.`);
        }
        continue;
      }

      const { rows: [usuario] } = await client.query<{ codigo: number }>(
        `INSERT INTO usuario (nome, cpf, email, telefone, datanascimento, senha)
         VALUES ($1, $2, $3, '31999990000', '1990-01-01', $4) RETURNING codigo`,
        [conta.nome, conta.cpf, `conta-${conta.papel}@agenda.example`, gerarHashSenha(conta.senha)],
      );
      const cadastro = {
        paciente: "INSERT INTO paciente (codigo, numcartaonacionalsaude) VALUES ($1, '900000000000001')",
        secretario: 'INSERT INTO secretario (codigo, salario) VALUES ($1, 0)',
        administrador: 'INSERT INTO administrador (codigo) VALUES ($1)',
        medico: "INSERT INTO medico (codigo, crm, uf_crm) VALUES ($1, 999999998, 'MG')",
      };
      await client.query(cadastro[conta.papel], [usuario.codigo]);
    }
  });
  console.log('As quatro contas de teste estão disponíveis neste banco.');
}

criarContas()
  .catch((erro: { code?: string; message: string }) => {
    console.error(erro.code ?? erro.message);
    process.exitCode = 1;
  })
  .finally(() => banco?.end());
