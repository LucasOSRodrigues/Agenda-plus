import type { Pool } from 'pg';
import type { DadosCadastroPaciente, Paciente } from '@shared/agenda';
import { ErroHttp } from '../erros.js';
import { gerarHashSenha } from '../senhas.js';

const errosDuplicidade = new Map([
  ['uq_usuario_cpf', 'Já existe um cadastro com este CPF.'],
  ['uq_usuario_email_normalizado', 'Já existe um cadastro com este e-mail.'],
  ['uq_usuario_email', 'Já existe um cadastro com este e-mail.'],
  ['uq_paciente_cns', 'Já existe um cadastro com este Cartão Nacional de Saúde.'],
]);

export async function cadastrarPacienteNoBanco(banco: Pool, dados: DadosCadastroPaciente): Promise<Paciente> {
  const { CNS, Senha, ...dadosPessoais } = dados;
  if (!CNS || !/^\d{15}$/.test(CNS)) {
    throw new ErroHttp(400, 'Informe os 15 dígitos do Cartão Nacional de Saúde.');
  }
  if (dados.Nome.length > 100 || dados['E-mail'].length > 100) {
    throw new ErroHttp(400, 'Nome e e-mail devem ter até 100 caracteres.');
  }

  const senhaHash = gerarHashSenha(Senha);
  try {
    // As duas inserções ocorrem na mesma transação implícita.
    const { rows: [paciente] } = await banco.query<{ codigo: number }>(
      `WITH novo_usuario AS (
        INSERT INTO usuario (nome, cpf, email, telefone, datanascimento, senha)
        VALUES ($1, $2, $3, $4, $5, $6)
        RETURNING codigo
      )
      INSERT INTO paciente (codigo, numcartaonacionalsaude)
      SELECT codigo, $7 FROM novo_usuario
      RETURNING codigo`,
      [dados.Nome, dados.CPF, dados['E-mail'], dados.Telefone, dados.DataNascimento, senhaHash, CNS],
    );
    return { Código: paciente.codigo, ...dadosPessoais };
  } catch (erro) {
    const sql = erro as { code?: string; constraint?: string };
    const mensagem = sql.code === '23505' && errosDuplicidade.get(sql.constraint ?? '');
    if (mensagem) throw new ErroHttp(409, mensagem);
    throw erro;
  }
}
