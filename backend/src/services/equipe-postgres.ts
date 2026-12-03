import { banco, transacao } from '../database.js';
import { ErroHttp } from '../erros.js';
import { gerarHashSenha } from '../senhas.js';
import type { DadosCadastroEquipe, MembroEquipe } from '@shared/agenda';

const duplicidades: Record<string, string> = {
  uq_usuario_cpf: 'Já existe um cadastro com este CPF.',
  uq_usuario_email: 'Já existe um cadastro com este e-mail.',
  uq_usuario_email_normalizado: 'Já existe um cadastro com este e-mail.',
  uq_medico_crm_uf: 'Já existe um médico cadastrado com este CRM.',
};

export async function cadastrarEquipeNoBanco(
  dados: DadosCadastroEquipe,
  administrador: number,
): Promise<MembroEquipe> {
  if (!banco) throw new ErroHttp(503, 'Banco de dados indisponível.');
  if (dados.Nome.length > 100 || dados['E-mail'].length > 100) {
    throw new ErroHttp(400, 'Nome e e-mail devem ter até 100 caracteres.');
  }

  const nascimento = dados.DataNascimento ?? '';
  const data = new Date(nascimento);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(nascimento) || !Number.isFinite(data.getTime()) ||
      data.getUTCFullYear() < 1 || data.toISOString().slice(0, 10) !== nascimento || data > new Date()) {
    throw new ErroHttp(400, 'Informe uma data de nascimento válida.');
  }

  if (dados.Papel === 'Médico' &&
      (Number(dados.CRM) < 1 || Number(dados.CRM) > 2147483647 || dados.Especialidade.length > 100)) {
    throw new ErroHttp(400, 'Informe um CRM válido e uma especialidade de até 100 caracteres.');
  }
  if (dados.Papel === 'Secretário' &&
      !/^\d{1,8}(?:\.\d{1,2})?$/.test(dados.Salario ?? '')) {
    throw new ErroHttp(400, 'Informe um salário não negativo, com até duas casas decimais.');
  }

  const { Nome, CPF, 'E-mail': email, Telefone, Papel } = dados;
  const hash = gerarHashSenha(dados.Senha);
  try {
    return await transacao(banco, async (client) => {
      const { rows: [usuario] } = await client.query<{ codigo: number }>(
        `INSERT INTO usuario (nome, cpf, email, telefone, datanascimento, senha, codadministrador)
         VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING codigo`,
        [Nome, CPF, email, Telefone, nascimento, hash, administrador],
      );

      if (dados.Papel === 'Médico') {
        await client.query('INSERT INTO medico (codigo, crm, uf_crm) VALUES ($1, $2, $3)',
          [usuario.codigo, dados.CRM, dados.UFCRM]);
        // O esquema original usa códigos manuais para especialidades.
        await client.query('LOCK TABLE especialidade IN SHARE ROW EXCLUSIVE MODE');
        const { rows: [especialidade] } = await client.query<{ id_especialidade: number }>(
          `INSERT INTO especialidade (id_especialidade, nome)
           SELECT COALESCE(MAX(id_especialidade), 0) + 1, $1 FROM especialidade
           ON CONFLICT (nome) DO UPDATE SET nome = EXCLUDED.nome RETURNING id_especialidade`,
          [dados.Especialidade],
        );
        await client.query('INSERT INTO medico_possui_especialidade (codmedico, idespecialidade) VALUES ($1, $2)',
          [usuario.codigo, especialidade.id_especialidade]);
      } else {
        await client.query('INSERT INTO secretario (codigo, salario) VALUES ($1, $2)',
          [usuario.codigo, dados.Salario]);
      }
      return { Código: usuario.codigo, Nome, CPF, 'E-mail': email, Telefone, Papel };
    });
  } catch (erro) {
    const sql = erro as { code?: string; constraint?: string };
    const mensagem = sql.code === '23505' && duplicidades[sql.constraint ?? ''];
    if (mensagem) throw new ErroHttp(409, mensagem);
    throw erro;
  }
}
