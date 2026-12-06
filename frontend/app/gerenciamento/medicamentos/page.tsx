'use client';

// Tela de medicamentos da secretaria (/gerenciamento/medicamentos) (H11)
// A secretária cadastra medicamentos, atualiza o estoque de cada clínica,
// abre a receita anexada e aprova (com baixa no estoque) ou recusa as reservas dos pacientes

import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import Pagina from '../../componentes/pagina';
import { listarClinicas } from '../../../services/horarios';
import {
  ErroApi,
  atualizarEstoque,
  cadastrarMedicamento,
  decidirReserva,
  enderecoDaReceita,
  listarEstoque,
  listarReservasGerenciamento,
} from '../../../services/estoque';
import type {
  Clinica,
  DecisaoReserva,
  ItemEstoque,
  ReservaGerenciamento,
  StatusReserva,
} from '@shared/agenda';
import estilos from './medicamentos.module.css';

type Aviso = { texto: string; sucesso: boolean };
// '' = todas as reservas
type FiltroStatus = StatusReserva | '';

type FormularioMedicamento = {
  CNPJ: string;
  Nome: string;
  Dosagem: string;
  Quantidade: string;
  ExigeReceita: boolean;
};

const FORMULARIO_VAZIO: FormularioMedicamento = {
  CNPJ: '',
  Nome: '',
  Dosagem: '',
  Quantidade: '',
  ExigeReceita: false,
};

const CLASSE_STATUS: Record<StatusReserva, string> = {
  Pendente: 'status-pendente',
  Confirmada: 'status-confirmada',
  Recusada: 'status-recusada',
};

const OPCOES_FILTRO: { valor: FiltroStatus; texto: string }[] = [
  { valor: 'Pendente', texto: 'Pendentes' },
  { valor: 'Confirmada', texto: 'Aprovadas' },
  { valor: 'Recusada', texto: 'Recusadas' },
  { valor: '', texto: 'Todas' },
];

// Status como a secretária fala: reserva "aprovada", não "confirmada"
const TEXTO_STATUS: Record<StatusReserva, string> = {
  Pendente: 'Pendente',
  Confirmada: 'Aprovada',
  Recusada: 'Recusada',
};

function chaveEstoque(item: { Clinica: { CNPJ: string }; Código: number }): string {
  return `${item.Clinica.CNPJ}-${item.Código}`;
}

// AAAA-MM-DD -> DD/MM/AAAA
function formatarData(data: string): string {
  const [ano, mes, dia] = data.split('-');
  return `${dia}/${mes}/${ano}`;
}

function dataDeHoje(): string {
  const hoje = new Date();
  return `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, '0')}-${String(hoje.getDate()).padStart(2, '0')}`;
}

function formatarDosagem(dosagem: number): string {
  return `${Number(dosagem).toLocaleString('pt-BR')} mg`;
}

export default function GerenciamentoMedicamentosPage() {
  const router = useRouter();
  const [clinicas, setClinicas] = useState<Clinica[]>([]);
  const [estoque, setEstoque] = useState<ItemEstoque[]>([]);
  const [reservas, setReservas] = useState<ReservaGerenciamento[]>([]);
  const [filtro, setFiltro] = useState<FiltroStatus>('Pendente');
  const [filtroClinica, setFiltroClinica] = useState('');
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState('');
  const [aviso, setAviso] = useState<Aviso | null>(null);

  const [formulario, setFormulario] = useState<FormularioMedicamento>(FORMULARIO_VAZIO);
  const [cadastrando, setCadastrando] = useState(false);
  // Quantidades digitadas na tabela de estoque e ainda não salvas, por chave do item
  const [quantidades, setQuantidades] = useState<Record<string, string>>({});
  // Ação em andamento: "estoque-<chave>" ou "reserva-<número>"
  const [enviando, setEnviando] = useState('');
  const [recusando, setRecusando] = useState<number | null>(null);
  const [justificativa, setJustificativa] = useState('');
  const [hoje, setHoje] = useState('');

  // Sessão expirada volta ao login; os outros erros aparecem na tela
  function tratarErro(e: unknown, padrao: string): string {
    if (e instanceof ErroApi && e.status === 401) {
      router.replace('/');
      return '';
    }
    return e instanceof Error ? e.message : padrao;
  }

  async function carregarReservas(status: FiltroStatus) {
    setReservas(await listarReservasGerenciamento(status || undefined));
  }

  async function carregarEstoque() {
    setEstoque(await listarEstoque());
  }

  // Ao abrir a tela: clínicas, estoque e reservas pendentes
  useEffect(() => {
    setHoje(dataDeHoje());
    (async () => {
      try {
        const [listaClinicas] = await Promise.all([listarClinicas(), carregarEstoque(), carregarReservas('Pendente')]);
        setClinicas(listaClinicas);
      } catch (e) {
        setErro(tratarErro(e, 'Não foi possível carregar os medicamentos.'));
      } finally {
        setCarregando(false);
      }
    })();
  }, []);

  async function alterarFiltro(event: ChangeEvent<HTMLSelectElement>) {
    const novo = event.target.value as FiltroStatus;
    setFiltro(novo);
    setRecusando(null);
    setAviso(null);
    try {
      await carregarReservas(novo);
    } catch (e) {
      setAviso({ texto: tratarErro(e, 'Não foi possível carregar as reservas.'), sucesso: false });
    }
  }

  function alterarCampo(event: ChangeEvent<HTMLInputElement | HTMLSelectElement>) {
    const { name, value, type } = event.target;
    const valor = type === 'checkbox' ? (event.target as HTMLInputElement).checked : value;
    setFormulario((atual) => ({ ...atual, [name]: valor }));
  }

  async function cadastrar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAviso(null);
    const dosagem = Number(formulario.Dosagem.replace(',', '.'));
    const quantidade = Number(formulario.Quantidade);

    if (!formulario.CNPJ || !formulario.Nome.trim() || !formulario.Dosagem || formulario.Quantidade === '') {
      setAviso({ texto: 'Preencha todos os campos do medicamento.', sucesso: false });
      return;
    }
    if (!(dosagem > 0)) {
      setAviso({ texto: 'A dosagem deve ser um número maior que zero.', sucesso: false });
      return;
    }
    if (!Number.isInteger(quantidade) || quantidade < 0) {
      setAviso({ texto: 'A quantidade deve ser um número inteiro, zero ou mais.', sucesso: false });
      return;
    }

    setCadastrando(true);
    try {
      const novo = await cadastrarMedicamento({
        Nome: formulario.Nome.trim(),
        Dosagem: dosagem,
        ExigeReceita: formulario.ExigeReceita,
        Clinica: { CNPJ: formulario.CNPJ },
        Quantidade: quantidade,
      });
      await carregarEstoque();
      setFormulario({ ...FORMULARIO_VAZIO, CNPJ: formulario.CNPJ });
      setAviso({ texto: `${novo.Nome} cadastrado no estoque de ${novo.Clinica.Nome}.`, sucesso: true });
    } catch (e) {
      setAviso({ texto: tratarErro(e, 'Não foi possível cadastrar o medicamento.'), sucesso: false });
    } finally {
      setCadastrando(false);
    }
  }

  async function salvarQuantidade(item: ItemEstoque) {
    const chave = chaveEstoque(item);
    const quantidade = Number(quantidades[chave]);
    setAviso(null);
    if (quantidades[chave] === '' || !Number.isInteger(quantidade) || quantidade < 0) {
      setAviso({ texto: 'A quantidade deve ser um número inteiro, zero ou mais.', sucesso: false });
      return;
    }

    setEnviando(`estoque-${chave}`);
    try {
      const atualizado = await atualizarEstoque({
        Clinica: { CNPJ: item.Clinica.CNPJ },
        Medicamento: { Código: item.Código },
        Quantidade: quantidade,
      });
      setEstoque((atual) => atual.map((i) => (chaveEstoque(i) === chave ? atualizado : i)));
      setQuantidades(({ [chave]: _salvo, ...resto }) => resto);
      setAviso({ texto: `Estoque de ${item.Nome} atualizado para ${quantidade}.`, sucesso: true });
    } catch (e) {
      setAviso({ texto: tratarErro(e, 'Não foi possível atualizar o estoque.'), sucesso: false });
    } finally {
      setEnviando('');
    }
  }

  // Aprovar muda o estoque, então as duas listas são recarregadas depois da decisão
  async function decidir(reserva: ReservaGerenciamento, decisao: DecisaoReserva) {
    setEnviando(`reserva-${reserva.Número}`);
    setAviso(null);
    try {
      await decidirReserva(reserva.Número, decisao);
      setRecusando(null);
      setAviso({
        texto: decisao.Status === 'Confirmada'
          ? `Reserva #${reserva.Número} aprovada. ${reserva.QuantidadeSolicitada} unidade(s) de ${reserva.Medicamento.Nome} saíram do estoque.`
          : `Reserva #${reserva.Número} recusada.`,
        sucesso: true,
      });
    } catch (e) {
      setAviso({ texto: tratarErro(e, 'Não foi possível registrar a decisão.'), sucesso: false });
    } finally {
      setEnviando('');
    }
    try {
      await Promise.all([carregarReservas(filtro), carregarEstoque()]);
    } catch (e) {
      setErro(tratarErro(e, 'Não foi possível recarregar os dados.'));
    }
  }

  function recusar(event: FormEvent<HTMLFormElement>, reserva: ReservaGerenciamento) {
    event.preventDefault();
    if (!justificativa.trim()) {
      setAviso({ texto: 'Informe a justificativa da recusa.', sucesso: false });
      return;
    }
    decidir(reserva, { Status: 'Recusada', Justificativa: justificativa.trim() });
  }

  const estoqueFiltrado = estoque.filter((item) => !filtroClinica || item.Clinica.CNPJ === filtroClinica);

  return (
    <Pagina
      area="secretaria"
      titulo="Medicamentos"
      descricao="Cadastre medicamentos, atualize o estoque e avalie as reservas dos pacientes."
      className="gerenciamento-conteudo"
    >
      <section className="painel" aria-labelledby="cadastro-medicamento-title">
        <h2 id="cadastro-medicamento-title" className="titulo-secao">Cadastrar medicamento</h2>
        <form className="formulario-horario" onSubmit={cadastrar} noValidate>
          <div className="field">
            <label htmlFor="medicamento-clinica">Clínica</label>
            <select id="medicamento-clinica" name="CNPJ" value={formulario.CNPJ} onChange={alterarCampo} required>
              <option value="">Selecione</option>
              {clinicas.map((clinica) => (
                <option key={clinica.CNPJ} value={clinica.CNPJ}>{clinica.Nome}</option>
              ))}
            </select>
          </div>

          <div className="field">
            <label htmlFor="medicamento-nome">Nome</label>
            <input id="medicamento-nome" name="Nome" maxLength={100} placeholder="Ex.: Amoxicilina"
              value={formulario.Nome} onChange={alterarCampo} required />
          </div>

          <div className="field campo-hora">
            <label htmlFor="medicamento-dosagem">Dosagem (mg)</label>
            <input id="medicamento-dosagem" name="Dosagem" type="number" min="0.01" step="0.01" inputMode="decimal"
              value={formulario.Dosagem} onChange={alterarCampo} required />
          </div>

          <div className="field campo-hora">
            <label htmlFor="medicamento-quantidade">Quantidade</label>
            <input id="medicamento-quantidade" name="Quantidade" type="number" min="0" step="1" inputMode="numeric"
              value={formulario.Quantidade} onChange={alterarCampo} required />
          </div>

          <label className={estilos.opcao}>
            <input type="checkbox" name="ExigeReceita" checked={formulario.ExigeReceita} onChange={alterarCampo} />
            Exige receita médica
          </label>

          <div className="cadastro-acoes">
            <button type="submit" className="botao-cadastrar" disabled={cadastrando}>
              {cadastrando ? 'Cadastrando...' : 'Cadastrar medicamento'}
            </button>
          </div>
        </form>
      </section>

      <div className={estilos.colunaPrincipal}>
        {erro && <p className="aviso aviso-erro" role="alert">{erro}</p>}
        <p className={`aviso${aviso && !aviso.sucesso ? ' aviso-erro' : ''}`} role="status" hidden={!aviso}>
          {aviso?.texto}
        </p>

        <section aria-labelledby="reservas-title">
          <h2 id="reservas-title" className="titulo-secao">Reservas dos pacientes</h2>
          <div className="field filtro-solicitacoes">
            <label htmlFor="filtro-status">Status da reserva</label>
            <select id="filtro-status" value={filtro} onChange={alterarFiltro}>
              {OPCOES_FILTRO.map((opcao) => (
                <option key={opcao.texto} value={opcao.valor}>{opcao.texto}</option>
              ))}
            </select>
          </div>

          {carregando && <p className="form-message" role="status">Carregando reservas...</p>}
          {!carregando && !erro && reservas.length === 0 && (
            <p className="sem-horarios">
              {filtro === 'Pendente' ? 'Nenhuma reserva aguardando avaliação.' : 'Nenhuma reserva encontrada.'}
            </p>
          )}

          {reservas.length > 0 && (
            <ul className="lista-horarios">
              {reservas.map((reserva) => {
                const estaEnviando = enviando === `reserva-${reserva.Número}`;
                const validade = reserva.DataValidadeReceita;
                const vencida = Boolean(validade && hoje && validade < hoje);
                const idJustificativa = `justificativa-reserva-${reserva.Número}`;

                return (
                  <li className="horario" key={reserva.Número}>
                    <span className="horario-hora">
                      Reserva #{reserva.Número}
                      <br />
                      {formatarData(reserva.DataReserva)}
                    </span>

                    <div className="horario-detalhes">
                      <strong>{reserva.Paciente.Nome}</strong>
                      <span>
                        {reserva.Medicamento.Nome} {formatarDosagem(reserva.Medicamento.Dosagem)} ·{' '}
                        {reserva.QuantidadeSolicitada} unidade(s)
                      </span>
                      <span>{reserva.Clinica.Nome}</span>

                      {reserva.PossuiReceita ? (
                        <span>
                          <a href={enderecoDaReceita(reserva.Número)} target="_blank" rel="noopener noreferrer">
                            Ver receita
                          </a>
                          {validade && (
                            <> · válida até {formatarData(validade)}
                              {vencida && <strong className={estilos.alerta}> (vencida)</strong>}
                            </>
                          )}
                        </span>
                      ) : (
                        <span className={reserva.Medicamento.ExigeReceita ? estilos.alerta : undefined}>
                          {reserva.Medicamento.ExigeReceita ? 'Exige receita, mas nenhuma foi anexada' : 'Não exige receita'}
                        </span>
                      )}

                      {reserva.Status === 'Recusada' && (
                        <p className="justificativa">
                          <strong>Motivo da recusa:</strong> {reserva.Justificativa || 'Não informado.'}
                        </p>
                      )}

                      {recusando === reserva.Número && (
                        <form className="formulario-recusa" onSubmit={(event) => recusar(event, reserva)} noValidate>
                          <label htmlFor={idJustificativa}>Justificativa da recusa</label>
                          <textarea
                            id={idJustificativa}
                            value={justificativa}
                            onChange={(event) => setJustificativa(event.target.value)}
                            placeholder="Ex.: a receita está vencida. Envie uma receita atualizada."
                            rows={3}
                            maxLength={500}
                            required
                            autoFocus
                          />
                          <div className="formulario-recusa-acoes">
                            <button type="button" className="botao-secundario" disabled={estaEnviando}
                              onClick={() => setRecusando(null)}>
                              Voltar
                            </button>
                            <button type="submit" className="botao-recusar" disabled={estaEnviando}>
                              {estaEnviando ? 'Recusando...' : 'Confirmar recusa'}
                            </button>
                          </div>
                        </form>
                      )}
                    </div>

                    <div className="horario-acao">
                      <span className={`status ${CLASSE_STATUS[reserva.Status]}`}>{TEXTO_STATUS[reserva.Status]}</span>
                      {reserva.Status === 'Pendente' && recusando !== reserva.Número && (
                        <>
                          <button type="button" className="botao-solicitar" disabled={estaEnviando}
                            onClick={() => decidir(reserva, { Status: 'Confirmada' })}>
                            {estaEnviando ? 'Aprovando...' : 'Aprovar'}
                          </button>
                          <button type="button" className="botao-secundario" disabled={estaEnviando}
                            onClick={() => { setRecusando(reserva.Número); setJustificativa(''); setAviso(null); }}>
                            Recusar
                          </button>
                        </>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section aria-labelledby="estoque-title">
          <h2 id="estoque-title" className="titulo-secao">Estoque</h2>
          <div className="field filtro-solicitacoes">
            <label htmlFor="filtro-clinica-estoque">Clínica</label>
            <select id="filtro-clinica-estoque" value={filtroClinica} onChange={(e) => setFiltroClinica(e.target.value)}>
              <option value="">Todas as clínicas</option>
              {clinicas.map((clinica) => (
                <option key={clinica.CNPJ} value={clinica.CNPJ}>{clinica.Nome}</option>
              ))}
            </select>
          </div>

          {!carregando && estoqueFiltrado.length === 0 ? (
            <p className="sem-horarios">Nenhum medicamento no estoque.</p>
          ) : (
            <div className={estilos.tabelaWrapper}>
              <table className={estilos.tabela}>
                <thead>
                  <tr>
                    <th scope="col">Medicamento</th>
                    <th scope="col">Clínica</th>
                    <th scope="col">Em reservas pendentes</th>
                    <th scope="col">Em estoque</th>
                  </tr>
                </thead>
                <tbody>
                  {estoqueFiltrado.map((item) => {
                    const chave = chaveEstoque(item);
                    const editado = quantidades[chave];
                    const idQuantidade = `quantidade-${chave}`;
                    return (
                      <tr key={chave}>
                        <td>
                          <strong>{item.Nome}</strong> {formatarDosagem(item.Dosagem)}
                          {item.ExigeReceita && <span className={estilos.etiqueta}>Receita</span>}
                        </td>
                        <td>{item.Clinica.Nome}</td>
                        <td className={item.QuantidadePendente > item.Quantidade ? estilos.alerta : undefined}>
                          {item.QuantidadePendente}
                        </td>
                        <td>
                          <div className={estilos.edicaoQuantidade}>
                            <label htmlFor={idQuantidade} className={estilos.somenteLeitor}>
                              Quantidade de {item.Nome} em {item.Clinica.Nome}
                            </label>
                            <input
                              id={idQuantidade}
                              type="number"
                              min="0"
                              step="1"
                              value={editado ?? String(item.Quantidade)}
                              onChange={(e) => setQuantidades((atual) => ({ ...atual, [chave]: e.target.value }))}
                            />
                            <button
                              type="button"
                              className="botao-secundario"
                              disabled={editado === undefined || enviando === `estoque-${chave}`}
                              onClick={() => salvarQuantidade(item)}
                            >
                              {enviando === `estoque-${chave}` ? 'Salvando...' : 'Salvar'}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </Pagina>
  );
}
