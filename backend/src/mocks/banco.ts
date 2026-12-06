// Dados fictícios usados enquanto o banco de dados não é implementado
// Os nomes das entidades e dos atributos seguem o diagrama ERE do TP1 de BD1

import type {
  Clinica,
  Horario,
  Medico,
  Paciente,
  Solicitacao,
  StatusHorario,
  StatusSolicitacao,
} from '@shared/agenda';

// Valores do atributo Status de Horário
export const STATUS_HORARIO = {
  LIBERADO: 'Liberado',
  BLOQUEADO: 'Bloqueado',
  RESERVADO: 'Reservado',
} as const satisfies Record<string, StatusHorario>;

// Clinica: CNPJ (chave), Nome, Endereço (Logradouro, Número, Bairro, Cidade)
// e E-mail (multivalorado)
export const clinicas: Clinica[] = [
  {
    CNPJ: '11222333000181',
    Nome: 'Clínica Centro',
    Endereço: {
      Logradouro: 'Rua São José',
      Número: '120',
      Bairro: 'Centro',
      Cidade: 'Ouro Preto',
    },
    'E-mail': ['contato.clinicacentro@gmail.com'],
  },
  {
    CNPJ: '44555666000172',
    Nome: 'Clínica Bauxita',
    Endereço: {
      Logradouro: 'Rua Quatro',
      Número: '45',
      Bairro: 'Bauxita',
      Cidade: 'Ouro Preto',
    },
    'E-mail': [
      'contato1.clinicabauxita@gmail.com',
      'contato2.clinicabauxita@gmail.com',
    ],
  },
];

// Médico (subclasse de Usuário)
// De Usuário: Código (chave) e Nome. De Médico: CRM, UFCRM e Especialidade
export const medicos: Medico[] = [
  { Código: 1, Nome: 'Ana Paula Ribeiro', CRM: '45821', UFCRM: 'MG', Especialidade: 'Clínica Geral' },
  { Código: 2, Nome: 'Carlos Eduardo Lima', CRM: '38107', UFCRM: 'MG', Especialidade: 'Cardiologia' },
  { Código: 3, Nome: 'Fernanda Costa', CRM: '51234', UFCRM: 'MG', Especialidade: 'Pediatria' },
  { Código: 4, Nome: 'Rodrigo Almeida', CRM: '29876', UFCRM: 'SP', Especialidade: 'Clínica Geral' },
];

// Data no formato AAAA-MM-DD, contando a partir de hoje
// Assim os horários fictícios nunca ficam todos no passado
function diasAPartirDeHoje(dias: number): string {
  const data = new Date();
  data.setDate(data.getDate() + dias);
  const ano = data.getFullYear();
  const mes = String(data.getMonth() + 1).padStart(2, '0');
  const dia = String(data.getDate()).padStart(2, '0');
  return `${ano}-${mes}-${dia}`;
}

const CLINICA_CENTRO = { CNPJ: '11222333000181' };
const CLINICA_BAUXITA = { CNPJ: '44555666000172' };

// Horário (entidade fraca): Data e HoraInicio (chaves parciais), HoraFim e Status
// Médico: dono do horário, pelo relacionamento identificador "Tem"
// A chave completa do horário é Médico + Data + HoraInicio
// Clinica: clínica que fornece o horário, pelo relacionamento "Fornece"
const { LIBERADO, BLOQUEADO, RESERVADO } = STATUS_HORARIO;

export const horarios: Horario[] = [
  { Médico: { Código: 1 }, Clinica: CLINICA_CENTRO, Data: diasAPartirDeHoje(1), HoraInicio: '08:00', HoraFim: '08:30', Status: LIBERADO },
  { Médico: { Código: 1 }, Clinica: CLINICA_CENTRO, Data: diasAPartirDeHoje(1), HoraInicio: '08:30', HoraFim: '09:00', Status: RESERVADO },
  { Médico: { Código: 1 }, Clinica: CLINICA_CENTRO, Data: diasAPartirDeHoje(1), HoraInicio: '09:00', HoraFim: '09:30', Status: LIBERADO },
  { Médico: { Código: 1 }, Clinica: CLINICA_CENTRO, Data: diasAPartirDeHoje(2), HoraInicio: '14:00', HoraFim: '14:30', Status: LIBERADO },
  { Médico: { Código: 1 }, Clinica: CLINICA_CENTRO, Data: diasAPartirDeHoje(2), HoraInicio: '14:30', HoraFim: '15:00', Status: BLOQUEADO },

  { Médico: { Código: 2 }, Clinica: CLINICA_CENTRO, Data: diasAPartirDeHoje(1), HoraInicio: '10:00', HoraFim: '10:40', Status: LIBERADO },
  { Médico: { Código: 2 }, Clinica: CLINICA_CENTRO, Data: diasAPartirDeHoje(3), HoraInicio: '10:00', HoraFim: '10:40', Status: RESERVADO },
  { Médico: { Código: 2 }, Clinica: CLINICA_CENTRO, Data: diasAPartirDeHoje(3), HoraInicio: '10:40', HoraFim: '11:20', Status: LIBERADO },
  { Médico: { Código: 2 }, Clinica: CLINICA_CENTRO, Data: diasAPartirDeHoje(5), HoraInicio: '15:00', HoraFim: '15:40', Status: LIBERADO },

  { Médico: { Código: 3 }, Clinica: CLINICA_BAUXITA, Data: diasAPartirDeHoje(2), HoraInicio: '08:00', HoraFim: '08:30', Status: LIBERADO },
  { Médico: { Código: 3 }, Clinica: CLINICA_BAUXITA, Data: diasAPartirDeHoje(2), HoraInicio: '08:30', HoraFim: '09:00', Status: LIBERADO },
  { Médico: { Código: 3 }, Clinica: CLINICA_BAUXITA, Data: diasAPartirDeHoje(4), HoraInicio: '13:00', HoraFim: '13:30', Status: BLOQUEADO },
  { Médico: { Código: 3 }, Clinica: CLINICA_BAUXITA, Data: diasAPartirDeHoje(4), HoraInicio: '13:30', HoraFim: '14:00', Status: LIBERADO },

  { Médico: { Código: 4 }, Clinica: CLINICA_BAUXITA, Data: diasAPartirDeHoje(1), HoraInicio: '16:00', HoraFim: '16:30', Status: RESERVADO },
  { Médico: { Código: 4 }, Clinica: CLINICA_BAUXITA, Data: diasAPartirDeHoje(3), HoraInicio: '09:00', HoraFim: '09:30', Status: LIBERADO },
  { Médico: { Código: 4 }, Clinica: CLINICA_BAUXITA, Data: diasAPartirDeHoje(5), HoraInicio: '09:30', HoraFim: '10:00', Status: LIBERADO },
];

// ---------------------------------------------------------------------------
// Solicitações de agendamento (H04 e H05)
// ---------------------------------------------------------------------------

// Valores do atributo Status de Solicitação
export const STATUS_SOLICITACAO = {
  PENDENTE: 'Pendente',
  CONFIRMADA: 'Confirmada',
  RECUSADA: 'Recusada',
} as const satisfies Record<string, StatusSolicitacao>;

// Provisório: ainda não há autenticação, então o paciente logado é sempre este
export const PACIENTE_LOGADO = { Código: 100 };

// Paciente (subclasse de Usuário): o paciente logado e outro paciente fictício,
// para a secretária ver solicitações de mais de uma pessoa (H08)
export const pacientes: Paciente[] = [
  {
    Código: 100,
    Nome: 'Mariana Alves',
    CPF: '52998224725',
    'E-mail': 'mariana.alves@example.com',
    Telefone: '31988887777',
    DataNascimento: '1994-03-12',
  },
  {
    Código: 101,
    Nome: 'João Pereira',
    CPF: '12345678909',
    'E-mail': 'joao.pereira@example.com',
    Telefone: '31977776666',
    DataNascimento: '1987-08-25',
  },
];

// Momento X horas atrás, em formato ISO (para a data em que a solicitação foi feita)
function horasAtras(horas: number): string {
  return new Date(Date.now() - horas * 60 * 60 * 1000).toISOString();
}

// Solicitação: Código (chave), Paciente (quem pediu), Médico + Data + HoraInicio
// (o Horário escolhido), DataSolicitacao, Status e Justificativa
// A Justificativa só é preenchida quando o Status é Recusada (informada pelo secretário)
export const solicitacoes: Solicitacao[] = [
  {
    Código: 1,
    Paciente: { Código: 100 },
    Médico: { Código: 1 },
    Data: diasAPartirDeHoje(1),
    HoraInicio: '08:30',
    DataSolicitacao: horasAtras(30),
    Status: STATUS_SOLICITACAO.CONFIRMADA,
    Justificativa: '',
  },
  {
    Código: 2,
    Paciente: { Código: 100 },
    Médico: { Código: 1 },
    Data: diasAPartirDeHoje(2),
    HoraInicio: '14:00',
    DataSolicitacao: horasAtras(2),
    Status: STATUS_SOLICITACAO.PENDENTE,
    Justificativa: '',
  },
  {
    Código: 3,
    Paciente: { Código: 100 },
    Médico: { Código: 2 },
    Data: diasAPartirDeHoje(1),
    HoraInicio: '10:00',
    DataSolicitacao: horasAtras(20),
    Status: STATUS_SOLICITACAO.RECUSADA,
    Justificativa: 'O médico precisou reorganizar a agenda deste dia. Escolha outro horário.',
  },
  // Mesmo horário da solicitação 2, pedido por outro paciente:
  // ao confirmar uma delas, a outra é recusada automaticamente
  {
    Código: 4,
    Paciente: { Código: 101 },
    Médico: { Código: 1 },
    Data: diasAPartirDeHoje(2),
    HoraInicio: '14:00',
    DataSolicitacao: horasAtras(5),
    Status: STATUS_SOLICITACAO.PENDENTE,
    Justificativa: '',
  },
  {
    Código: 5,
    Paciente: { Código: 101 },
    Médico: { Código: 3 },
    Data: diasAPartirDeHoje(2),
    HoraInicio: '08:00',
    DataSolicitacao: horasAtras(1),
    Status: STATUS_SOLICITACAO.PENDENTE,
    Justificativa: '',
  },
];

import type {
  DadosReservaMedicamento,
  Medicamento,
  MedicamentoDisponivel,
  ReservaDetalhada,
} from '@shared/agenda';
import { ErroHttp } from '../erros.js';

type ItemEstoqueMock = {
  CNPJ: string;
  CodigoMedicamento: number;
  Quantidade: number;
};

type RegistroReservaMock = ReservaDetalhada & {
  ArquivoReceita?: Buffer;
  DataValidadeReceita?: string;
};

const medicamentosMock: Medicamento[] = [
  { Código: 1, Nome: 'Amoxicilina', Dosagem: 500, ExigeReceita: true },
  { Código: 2, Nome: 'Dipirona Sódica', Dosagem: 500, ExigeReceita: false },
  { Código: 3, Nome: 'Losartana Potássica', Dosagem: 50, ExigeReceita: true },
  { Código: 4, Nome: 'Paracetamol', Dosagem: 750, ExigeReceita: false },
];

// Vincula o estoque aos CNPJs já cadastrados no array `clinicas` do mock
const estoqueMock: ItemEstoqueMock[] = [
  { CNPJ: clinicas[0]?.CNPJ ?? '11111111000111', CodigoMedicamento: 1, Quantidade: 15 },
  { CNPJ: clinicas[0]?.CNPJ ?? '11111111000111', CodigoMedicamento: 2, Quantidade: 40 },
  { CNPJ: clinicas[0]?.CNPJ ?? '11111111000111', CodigoMedicamento: 3, Quantidade: 10 },
  { CNPJ: clinicas[1]?.CNPJ ?? clinicas[0]?.CNPJ ?? '11111111000111', CodigoMedicamento: 4, Quantidade: 25 },
];

const reservasMock: RegistroReservaMock[] = [];
let proximoNumeroReserva = 1;

function sanitizarReserva(registro: RegistroReservaMock): ReservaDetalhada {
  const { ArquivoReceita: _arquivo, DataValidadeReceita: _validade, ...reserva } = registro;
  return reserva;
}

export function medicamentosDisponiveisNoMock(cnpj?: string): MedicamentoDisponivel[] {
  return estoqueMock
    .filter((item) => !cnpj || item.CNPJ === cnpj)
    .map((item) => {
      const medicamento = medicamentosMock.find((m) => m.Código === item.CodigoMedicamento);
      const clinica = clinicas.find((c) => c.CNPJ === item.CNPJ);
      if (!medicamento || !clinica) return null;

      const totalPendente = reservasMock
        .filter(
          (r) =>
            r.Clinica.CNPJ === item.CNPJ &&
            r.Medicamento.Código === item.CodigoMedicamento &&
            r.Status === 'Pendente',
        )
        .reduce((soma, r) => soma + r.QuantidadeSolicitada, 0);

      const quantidadeDisponivel = Math.max(item.Quantidade - totalPendente, 0);
      if (quantidadeDisponivel <= 0) return null;

      return {
        ...medicamento,
        Clinica: clinica,
        Quantidade: quantidadeDisponivel,
      };
    })
    .filter((item): item is MedicamentoDisponivel => item !== null)
    .sort((a, b) => a.Nome.localeCompare(b.Nome) || a.Clinica.Nome.localeCompare(b.Clinica.Nome));
}
export function reservasDoPacienteNoMock(paciente: number): ReservaDetalhada[] {
  return reservasMock
    .filter((r) => r.Paciente.Código === paciente)
    .map(sanitizarReserva)
    .sort((a, b) => b.DataReserva.localeCompare(a.DataReserva) || b.Número - a.Número);
}

export function reservarMedicamentoNoMock(
  dados: DadosReservaMedicamento,
  paciente: number,
  arquivoReceita?: Buffer,
): ReservaDetalhada {
  if (!Number.isInteger(dados.QuantidadeSolicitada) || dados.QuantidadeSolicitada <= 0) {
    throw new ErroHttp(400, 'A quantidade solicitada deve ser maior que zero.');
  }

  const itemEstoque = estoqueMock.find(
    (e) => e.CNPJ === dados.Clinica.CNPJ && e.CodigoMedicamento === dados.Medicamento.Código,
  );
  const medicamento = medicamentosMock.find((m) => m.Código === dados.Medicamento.Código);
  const clinica = clinicas.find((c) => c.CNPJ === dados.Clinica.CNPJ);

  if (!itemEstoque || !medicamento || !clinica) {
    throw new ErroHttp(404, 'Medicamento não encontrado nesta clínica.');
  }

  if (medicamento.ExigeReceita && !arquivoReceita) {
    throw new ErroHttp(400, 'Este medicamento exige o envio da receita médica.');
  }

  const totalPendente = reservasMock
    .filter(
      (r) =>
        r.Clinica.CNPJ === dados.Clinica.CNPJ &&
        r.Medicamento.Código === dados.Medicamento.Código &&
        r.Status === 'Pendente',
    )
    .reduce((soma, r) => soma + r.QuantidadeSolicitada, 0);

  const disponivelReal = itemEstoque.Quantidade - totalPendente;
  if (disponivelReal < dados.QuantidadeSolicitada) {
    throw new ErroHttp(409, 'Quantidade indisponível em estoque para reserva.');
  }

  const novaReserva: RegistroReservaMock = {
    Número: proximoNumeroReserva++,
    Medicamento: medicamento,
    Clinica: clinica,
    Paciente: { Código: paciente },
    QuantidadeSolicitada: dados.QuantidadeSolicitada,
    DataReserva: new Date().toISOString().slice(0, 10),
    Status: 'Pendente',
    PossuiReceita: Boolean(arquivoReceita),
    Justificativa: '',
    ArquivoReceita: arquivoReceita,
    DataValidadeReceita: dados.DataValidadeReceita,
  };

  reservasMock.push(novaReserva);
  return sanitizarReserva(novaReserva);
}