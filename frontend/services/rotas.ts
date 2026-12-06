// Endereço e caminhos da API do backend
// O endereço vem de NEXT_PUBLIC_API_URL (ver .env.example)

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';

export const ROTAS = {
  login: `${API_URL}/login`,
  sessao: `${API_URL}/sessao`,
  logout: `${API_URL}/logout`,
  horarios: `${API_URL}/horarios`,
  horariosGerenciamento: `${API_URL}/gerenciamento/horarios`,
  statusHorarioGerenciamento: `${API_URL}/gerenciamento/horarios/status`,
  clinicas: `${API_URL}/clinicas`,
  medicos: `${API_URL}/medicos`,
  especialidades: `${API_URL}/especialidades`,
  pacientes: `${API_URL}/pacientes`,
  equipe: `${API_URL}/equipe`,
  agendaMedico: `${API_URL}/medico/agenda`,
  pacienteMedico: (codigo: number) => `${API_URL}/medico/pacientes/${codigo}`,
  solicitacoes: `${API_URL}/solicitacoes`,
  chavesSolicitadas: `${API_URL}/solicitacoes/chaves`,
  solicitacao: (codigo: number) => `${API_URL}/solicitacoes/${codigo}`,
  solicitacoesGerenciamento: `${API_URL}/gerenciamento/solicitacoes`,
  solicitacaoGerenciamento: (codigo: number) => `${API_URL}/gerenciamento/solicitacoes/${codigo}`,
  medicamentos: `${API_URL}/medicamentos`,
  reservas: `${API_URL}/reservas`,
  estoqueGerenciamento: `${API_URL}/gerenciamento/estoque`,
  medicamentosGerenciamento: `${API_URL}/gerenciamento/medicamentos`,
  reservasGerenciamento: `${API_URL}/gerenciamento/reservas`,
  reservaGerenciamento: (numero: number) => `${API_URL}/gerenciamento/reservas/${numero}`,
  receitaReserva: (numero: number) => `${API_URL}/gerenciamento/reservas/${numero}/receita`,
};
