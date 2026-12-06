// Funções usadas pelos testes de interface
// Os testes abrem o site no navegador com o Selenium e usam a tela como um paciente usaria

import defaultBrowser from 'default-browser';
import { Browser, Builder, By, until, type WebDriver } from 'selenium-webdriver';
import { Options as OpcoesChrome } from 'selenium-webdriver/chrome.js';
import { Options as OpcoesEdge } from 'selenium-webdriver/edge.js';
import { Options as OpcoesFirefox } from 'selenium-webdriver/firefox.js';
import { Select } from 'selenium-webdriver/lib/select.js';
import type { HorarioDetalhado } from '@shared/agenda';

// Endereços do frontend e da API
export const SITE = process.env.URL_SITE ?? 'http://localhost:3000';
export const API = process.env.URL_API ?? 'http://localhost:3001';

// Descobre o navegador padrão do computador (Windows, macOS ou Linux)
async function navegadorPadrao(): Promise<string> {
  try {
    const { name } = await defaultBrowser();
    if (/edge/i.test(name)) return 'edge';
    if (/firefox/i.test(name)) return 'firefox';
  } catch {
    // Não deu para descobrir o navegador padrão
  }
  return 'chrome';
}

// Abre o navegador padrão do computador
// O navegador abre sem janela por conta. Com MOSTRAR_NAVEGADOR=1, a janela aparece
export async function abrirNavegador(): Promise<WebDriver> {
  const nome = process.env.NAVEGADOR || (await navegadorPadrao());
  const comJanela = process.env.MOSTRAR_NAVEGADOR === '1';
  console.log(`Testes de interface no navegador: ${nome}`);

  if (nome === 'firefox') {
    const opcoes = new OpcoesFirefox();
    opcoes.addArguments('--width=1280', '--height=900');
    if (!comJanela) opcoes.addArguments('-headless');
    return new Builder().forBrowser(Browser.FIREFOX).setFirefoxOptions(opcoes).build();
  }

  if (nome === 'edge') {
    const opcoes = new OpcoesEdge();
    opcoes.addArguments(...argumentosChromium(comJanela));
    return new Builder().forBrowser(Browser.EDGE).setEdgeOptions(opcoes).build();
  }

  if (nome === 'chrome') {
    const opcoes = new OpcoesChrome();
    opcoes.addArguments(...argumentosChromium(comJanela));
    return new Builder().forBrowser(Browser.CHROME).setChromeOptions(opcoes).build();
  }

  throw new Error(`NAVEGADOR="${nome}" não existe. Use chrome, edge ou firefox.`);
}

// O Chrome e o Edge então recebem os mesmos argumentos
function argumentosChromium(comJanela: boolean): string[] {
  const argumentos = ['--window-size=1280,900', '--lang=pt-BR'];
  if (!comJanela) argumentos.push('--headless=new');
  return argumentos;
}

// Abre a tela de horários e espera os filtros aparecerem
export async function abrirTelaDeHorarios(navegador: WebDriver): Promise<void> {
  await navegador.get(`${SITE}/horarios`);
  await navegador.wait(until.elementLocated(By.id('filtro-clinica')), 15_000);
}

// Busca na API os horários disponíveis, com os mesmos filtros da tela
export async function buscarHorariosNaApi(filtros: Record<string, string> = {}): Promise<HorarioDetalhado[]> {
  const resposta = await fetch(`${API}/horarios?${new URLSearchParams(filtros)}`);
  return resposta.json();
}

// Resume cada horário em um texto ("2026-11-10 10:00 Ana Lima"), igual aos testes do backend
export function resumirHorarios(horarios: HorarioDetalhado[]): string[] {
  return horarios.map((horario) => `${horario.Data} ${horario.HoraInicio} ${horario.Médico.Nome}`);
}

// Mensagem que a tela mostra com o total de horários encontrados
export function textoDoTotal(total: number): string {
  return total === 1 ? '1 horário disponível.' : `${total} horários disponíveis.`;
}

// Espera a busca terminar e a tela mostrar o total esperado
// Com zero horários, a tela mostra o aviso de que não há horários
export async function esperarTotal(navegador: WebDriver, total: number): Promise<void> {
  if (total === 0) {
    await navegador.wait(until.elementLocated(By.css('p.sem-horarios')), 10_000);
    return;
  }
  const mensagem = await navegador.findElement(By.css('p.form-message'));
  await navegador.wait(until.elementTextIs(mensagem, textoDoTotal(total)), 10_000);
}

// Lê os horários listados na tela, no mesmo formato de resumirHorarios
export async function horariosNaTela(navegador: WebDriver): Promise<string[]> {
  const resumos: string[] = [];
  const dias = await navegador.findElements(By.css('section[aria-labelledby^="dia-"]'));
  for (const dia of dias) {
    // O dia está no próprio grupo
    const data = (await dia.getAttribute('aria-labelledby'))?.replace('dia-', '');
    for (const linha of await dia.findElements(By.css('li'))) {
      const hora = await linha.findElement(By.css('span')).getText(); // "10:00 – 10:30"
      const medico = await linha.findElement(By.css('strong')).getText();
      resumos.push(`${data} ${hora.slice(0, 5)} ${medico}`);
    }
  }
  return resumos;
}

// Especialidade ou clínica de cada horário
export async function colunaNaTela(navegador: WebDriver, coluna: 'especialidade' | 'clinica'): Promise<string[]> {
  const seletor = coluna === 'especialidade' ? 'li > div:nth-of-type(2) span' : 'li > div:nth-of-type(3) strong';
  const celulas = await navegador.findElements(By.css(`section[aria-labelledby^="dia-"] ${seletor}`));
  return Promise.all(celulas.map((celula) => celula.getText()));
}

// Escolhe uma opção de um filtro pelo texto
export async function escolherOpcao(navegador: WebDriver, idDoFiltro: string, texto: string): Promise<void> {
  const opcao = By.xpath(`//select[@id="${idDoFiltro}"]/option[normalize-space()="${texto}"]`);
  await navegador.wait(until.elementLocated(opcao), 10_000);
  await new Select(await navegador.findElement(By.id(idDoFiltro))).selectByVisibleText(texto);
}

// Preenche o campo de data (AAAA-MM-DD)
// O formato digitado muda com o idioma do navegador (dd/mm/aaaa ou mm/dd/aaaa),
export async function escolherData(navegador: WebDriver, data: string): Promise<void> {
  const campo = await navegador.findElement(By.id('filtro-data'));
  await navegador.executeScript(
    `const campo = arguments[0];
     Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(campo, arguments[1]);
     campo.dispatchEvent(new Event('input', { bubbles: true }));`,
    campo,
    data,
  );
}

// Data de hoje somada a alguns dias, no formato AAAA-MM-DD
export function diasAPartirDeHoje(dias: number): string {
  const data = new Date();
  data.setDate(data.getDate() + dias);
  const ano = data.getFullYear();
  const mes = String(data.getMonth() + 1).padStart(2, '0');
  const dia = String(data.getDate()).padStart(2, '0');
  return `${ano}-${mes}-${dia}`;
}
