'use client';

// Agenda do médico (/medico/agenda)
// O médico vê os seus atendimentos confirmados, filtrando por dia (H12),
// e abre os dados básicos do paciente a partir de cada atendimento (H13)

import { useEffect, useState, type ChangeEvent } from 'react';
import { useRouter } from 'next/navigation';
import Pagina from '../../componentes/pagina';
import { ErroPortalMedico, buscarPaciente, listarAgenda } from '../../../services/medico';
import type { AtendimentoAgenda, DadosBasicosPaciente } from '@shared/agenda';
import estilos from './agenda.module.css';

// Dados do paciente já buscados, ou o erro da busca, por código do paciente
type FichaPaciente = { dados?: DadosBasicosPaciente; erro?: string };

// Transforma a data (AAAA-MM-DD) em texto, ex.: "Quarta-feira, 5 de novembro"
function formatarData(data: string): string {
  const texto = new Date(`${data}T00:00`).toLocaleDateString('pt-BR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

function dataDeHoje(): string {
  const hoje = new Date();
  return `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, '0')}-${String(hoje.getDate()).padStart(2, '0')}`;
}

// Idade completa em anos na data de hoje
function idade(nascimento: string): number {
  const [ano, mes, dia] = nascimento.split('-').map(Number);
  const hoje = new Date();
  const fezAniversario = hoje.getMonth() + 1 > mes || (hoje.getMonth() + 1 === mes && hoje.getDate() >= dia);
  return hoje.getFullYear() - ano - (fezAniversario ? 0 : 1);
}

function formatarTelefone(numero: string): string {
  const partes = /^(\d{2})(\d{4,5})(\d{4})$/.exec(numero);
  return partes ? `(${partes[1]}) ${partes[2]}-${partes[3]}` : numero;
}

export default function AgendaMedicoPage() {
  const router = useRouter();
  const [data, setData] = useState('');
  const [atendimentos, setAtendimentos] = useState<AtendimentoAgenda[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState('');
  // Atendimento com a ficha do paciente aberta, e as fichas já buscadas
  const [aberto, setAberto] = useState<number | null>(null);
  const [fichas, setFichas] = useState<Record<number, FichaPaciente>>({});

  async function carregar(dia: string) {
    setCarregando(true);
    setErro('');
    setAberto(null);
    try {
      setAtendimentos(await listarAgenda(dia || undefined));
    } catch (e) {
      if (e instanceof ErroPortalMedico && e.status === 401) {
        router.replace('/');
        return;
      }
      setAtendimentos([]);
      setErro(e instanceof Error ? e.message : 'Não foi possível carregar a agenda.');
    } finally {
      setCarregando(false);
    }
  }

  // A agenda abre no dia de hoje
  useEffect(() => {
    const hoje = dataDeHoje();
    setData(hoje);
    carregar(hoje);
  }, []);

  function alterarData(event: ChangeEvent<HTMLInputElement>) {
    setData(event.target.value);
    carregar(event.target.value);
  }

  function verProximos() {
    setData('');
    carregar('');
  }

  // Abre ou fecha a ficha; busca os dados só na primeira vez
  async function alternarFicha(atendimento: AtendimentoAgenda) {
    const codigo = atendimento.Paciente.Código;
    if (aberto === atendimento.Código) {
      setAberto(null);
      return;
    }
    setAberto(atendimento.Código);
    if (fichas[codigo]?.dados) return;
    try {
      const dados = await buscarPaciente(codigo);
      setFichas((atuais) => ({ ...atuais, [codigo]: { dados } }));
    } catch (e) {
      setFichas((atuais) => ({
        ...atuais,
        [codigo]: { erro: e instanceof Error ? e.message : 'Não foi possível carregar os dados do paciente.' },
      }));
    }
  }

  let mensagem = '';
  if (carregando) mensagem = 'Carregando agenda...';
  else if (!erro && atendimentos.length === 1) mensagem = '1 atendimento.';
  else if (!erro && atendimentos.length > 1) mensagem = `${atendimentos.length} atendimentos.`;

  return (
    <Pagina
      area="medico"
      titulo="Minha agenda"
      descricao="Consulte os seus atendimentos confirmados e os dados básicos de cada paciente."
      className="gerenciamento-conteudo"
    >
      <section className="painel" aria-labelledby="filtro-agenda-title">
        <h2 id="filtro-agenda-title" className="titulo-secao">Dia</h2>
        <div className="field">
          <label htmlFor="agenda-data">Data dos atendimentos</label>
          <input id="agenda-data" type="date" value={data} onChange={alterarData} />
        </div>
        <button type="button" className="botao-secundario" onClick={verProximos} disabled={!data}>
          Ver todos os próximos
        </button>
      </section>

      <section aria-labelledby="agenda-title">
        <h2 id="agenda-title" className="titulo-secao">
          {data ? formatarData(data) : 'Próximos atendimentos'}
        </h2>
        <p className="form-message" role="status">{mensagem}</p>
        {erro && <p className="aviso aviso-erro" role="alert">{erro}</p>}

        {!carregando && !erro && atendimentos.length === 0 && (
          <p className="sem-horarios">
            {data ? 'Nenhum atendimento confirmado neste dia.' : 'Nenhum atendimento confirmado a partir de hoje.'}
          </p>
        )}

        {!carregando && atendimentos.length > 0 && (
          <ul className="lista-horarios">
            {atendimentos.map((atendimento) => {
              const ficha = fichas[atendimento.Paciente.Código];
              const estaAberto = aberto === atendimento.Código;
              const idFicha = `ficha-${atendimento.Código}`;

              return (
                <li className="horario" key={atendimento.Código}>
                  <span className="horario-hora">
                    {!data && <>{formatarData(atendimento.Data)}<br /></>}
                    {atendimento.HoraInicio} – {atendimento.HoraFim}
                  </span>

                  <div className="horario-detalhes">
                    <strong>{atendimento.Paciente.Nome}</strong>
                    {atendimento.Clinica && (
                      <span>
                        {atendimento.Clinica.Nome} · {atendimento.Clinica.Endereço.Logradouro},{' '}
                        {atendimento.Clinica.Endereço.Número} – {atendimento.Clinica.Endereço.Bairro}
                      </span>
                    )}

                    {estaAberto && (
                      <div id={idFicha} className={estilos.ficha}>
                        {!ficha && <p role="status">Carregando dados do paciente...</p>}
                        {ficha?.erro && <p className="aviso aviso-erro" role="alert">{ficha.erro}</p>}
                        {ficha?.dados && (
                          <dl>
                            <dt>Idade</dt>
                            <dd>
                              {idade(ficha.dados.DataNascimento)} anos (nasceu em{' '}
                              {ficha.dados.DataNascimento.split('-').reverse().join('/')})
                            </dd>
                            <dt>Telefone</dt>
                            <dd>{formatarTelefone(ficha.dados.Telefone)}</dd>
                            <dt>E-mail</dt>
                            <dd>{ficha.dados['E-mail']}</dd>
                            <dt>Cartão Nacional de Saúde</dt>
                            <dd>{ficha.dados.CNS}</dd>
                          </dl>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="horario-acao">
                    <span className="status status-confirmada">Confirmado</span>
                    <button
                      type="button"
                      className="botao-secundario"
                      aria-expanded={estaAberto}
                      aria-controls={idFicha}
                      onClick={() => alternarFicha(atendimento)}
                    >
                      {estaAberto ? 'Fechar dados' : 'Dados do paciente'}
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </Pagina>
  );
}
