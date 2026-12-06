// Tipos das entidades do Agenda+, compartilhados entre frontend e backend
// Os nomes das entidades e dos atributos seguem o diagrama ERE do TP1 de BD1
// Este arquivo só pode ter tipos: ele é importado com "import type" e some no build

export type StatusHorario = 'Liberado' | 'Bloqueado' | 'Reservado';
export type StatusSolicitacao = 'Pendente' | 'Confirmada' | 'Recusada';

// Referências por chave, usadas nos relacionamentos
export type RefMedico = { Código: number };
export type RefClinica = { CNPJ: string };
export type RefPaciente = { Código: number };

export type Endereco = {
  Logradouro: string;
  Número: string;
  Bairro: string;
  Cidade: string;
};

export type Clinica = {
  CNPJ: string;
  Nome: string;
  Endereço: Endereco;
  'E-mail': string[];
};

export type Medico = {
  Código: number;
  Nome: string;
  CRM: string;
  UFCRM: string;
  Especialidade: string;
};

// Horário como fica guardado: Médico e Clinica são só as chaves
export type Horario = {
  Médico: RefMedico;
  Clinica: RefClinica;
  Data: string; // AAAA-MM-DD
  HoraInicio: string; // HH:MM
  HoraFim: string; // HH:MM
  Status: StatusHorario;
};

// Dados informados pela secretária ao cadastrar um horário
// O status é definido pelo sistema
export type DadosCadastroHorario = Omit<Horario, 'Status'>;

// Horário como volta para a tela: com Médico e Clinica completos
export type HorarioDetalhado = Omit<Horario, 'Médico' | 'Clinica'> & {
  Médico: Medico;
  Clinica: Clinica;
};

// Dados mínimos para identificar um horário (Médico + Data + HoraInicio)
export type ChaveHorario = {
  Médico: RefMedico;
  Data: string;
  HoraInicio: string;
};

// Alteração permitida pela secretária no gerenciamento de horários
export type StatusGerenciamentoHorario = Exclude<StatusHorario, 'Reservado'>;
export type AlteracaoStatusHorario = ChaveHorario & {
  Status: StatusGerenciamentoHorario;
};

export type Solicitacao = ChaveHorario & {
  Código: number;
  Paciente: RefPaciente;
  DataSolicitacao: string; // ISO
  Status: StatusSolicitacao;
  Justificativa: string;
};

// Solicitação como volta para a tela: com Médico, Clinica e HoraFim
export type SolicitacaoDetalhada = Omit<Solicitacao, 'Médico'> & {
  HoraFim: string;
  Médico: Medico;
  Clinica: Clinica | undefined;
};

// Decisão da secretária sobre uma solicitação pendente (H08)
// Recusar exige justificativa, que fica visível para o paciente
export type DecisaoSolicitacao =
  | { Status: 'Confirmada' }
  | { Status: 'Recusada'; Justificativa: string };

// Solicitação como volta para o gerenciamento da secretária:
// além dos detalhes do horário, traz o nome do paciente que pediu
export type SolicitacaoGerenciamento = Omit<SolicitacaoDetalhada, 'Paciente'> & {
  Paciente: { Código: number; Nome: string };
};

// Atendimento da agenda do médico (H12): solicitação confirmada de um horário dele,
// com o nome do paciente
export type AtendimentoAgenda = SolicitacaoGerenciamento;

// Filtros da busca de horários (vazio = não filtra)
export type FiltrosHorarios = {
  CNPJ?: string;
  Especialidade?: string;
  Data?: string;
};


// Paciente (subclasse de Usuário): Código e Nome vêm de Usuário
export type Paciente = {
  Código: number;
  Nome: string;
  CPF: string; // só os 11 números
  'E-mail': string;
  Telefone: string; // só os números, com DDD
  DataNascimento: string; // AAAA-MM-DD
};

// Dados informados pelo paciente ao se cadastrar (H02)
// O Código é definido pelo sistema e a Senha nunca volta da API
export type DadosCadastroPaciente = Omit<Paciente, 'Código'> & { Senha: string; CNS?: string };

// Dados básicos do paciente que o médico vê a partir de um atendimento da sua agenda (H13)
// Só o necessário para se preparar para a consulta: sem CPF e sem senha
export type DadosBasicosPaciente = {
  Código: number;
  Nome: string;
  DataNascimento: string; // AAAA-MM-DD
  Telefone: string;
  'E-mail': string;
  CNS: string; // Cartão Nacional de Saúde
};

// Papéis dos usuários do sistema
// O login (H01) vai usar o papel para decidir quais funções cada usuário vê
export type Papel = 'Paciente' | 'Médico' | 'Secretário' | 'Administrador';

// Papéis da equipe da clínica, cadastrados pelo administrador (H14)
export type PapelEquipe = Extract<Papel, 'Médico' | 'Secretário'>;

type DadosBaseEquipe = {
  DataNascimento?: string;
  Nome: string;
  CPF: string; // só os 11 números
  'E-mail': string;
  Telefone: string; // só os números, com DDD
  Senha: string;
};

// Dados informados pelo administrador ao cadastrar um membro da equipe (H14)
// Só o médico tem CRM, UFCRM e Especialidade. O Código é definido pelo sistema
export type DadosCadastroEquipe =
  | (DadosBaseEquipe & { Papel: 'Secretário'; Salario?: string })
  | (DadosBaseEquipe & {
      Papel: 'Médico';
      CRM: string; // só números
      UFCRM: string; // sigla da UF, ex.: MG
      Especialidade: string;
    });

// Membro da equipe como volta da API: nunca traz a Senha
export type MembroEquipe = {
  Código: number;
  Nome: string;
  CPF: string;
  'E-mail': string;
  Telefone: string;
  Papel: PapelEquipe;
};

export type StatusReserva = 'Pendente' | 'Confirmada' | 'Recusada';

export type RefMedicamento = { Código: number };

export type Medicamento = {
  Código: number;
  Nome: string;
  Dosagem: number;
  ExigeReceita: boolean;
};

// Relacionamento Disponibiliza (Clinica + Medicamento + Quantidade em estoque)
export type MedicamentoDisponivel = Medicamento & {
  Clinica: Clinica;
  Quantidade: number;
};

// Dados enviados pelo paciente ao solicitar uma reserva (H06)
export type DadosReservaMedicamento = {
  Clinica: RefClinica;
  Medicamento: RefMedicamento;
  QuantidadeSolicitada: number;
  DataValidadeReceita?: string; // AAAA-MM-DD (opcional)
};

// Reserva como volta para a tela do paciente
export type ReservaDetalhada = {
  Número: number;
  Medicamento: Medicamento;
  Clinica: Clinica;
  Paciente: RefPaciente;
  QuantidadeSolicitada: number;
  DataReserva: string; // AAAA-MM-DD
  Status: StatusReserva;
  PossuiReceita: boolean;
  Justificativa: string; // motivo da recusa ('' quando não foi recusada)
};

// Item do estoque visto pela secretária (H11): inclui itens zerados
// e quanto já está comprometido em reservas pendentes
export type ItemEstoque = MedicamentoDisponivel & {
  QuantidadePendente: number;
};

// Dados informados pela secretária ao cadastrar um medicamento no estoque de uma clínica (H11)
// Se já existir um medicamento com o mesmo nome e dosagem, ele é reaproveitado
export type DadosCadastroMedicamento = {
  Nome: string;
  Dosagem: number;
  ExigeReceita: boolean;
  Clinica: RefClinica;
  Quantidade: number;
};

// Nova quantidade em estoque de um medicamento numa clínica (H11)
export type AtualizacaoEstoque = {
  Clinica: RefClinica;
  Medicamento: RefMedicamento;
  Quantidade: number;
};

// Decisão da secretária sobre uma reserva pendente (H11)
// Recusar exige justificativa, que fica visível para o paciente
export type DecisaoReserva =
  | { Status: 'Confirmada' }
  | { Status: 'Recusada'; Justificativa: string };

// Reserva como volta para o gerenciamento da secretária
export type ReservaGerenciamento = Omit<ReservaDetalhada, 'Paciente'> & {
  Paciente: { Código: number; Nome: string };
  DataValidadeReceita: string | null; // AAAA-MM-DD
};