# PostgreSQL do Agenda+

## Jeito rápido (Linux, banco novo e vazio)

Com o PostgreSQL rodando (`systemctl status postgresql`) e o usuário `postgres` com senha `postgres`:

```bash
bash backend/database/preparar-banco-local.sh
```

O script cria o banco `agenda_plus`, aplica na ordem `AgendaBD`, `03_web`, `04_agendamentos`, `05_views_agendamentos`, `06_reservas_medicamentos`, `07_conta_ativa`, `08_estoque_receitas` e `dados-horarios`, e cria as contas de teste. Se o banco já existir, ele não mexe nele. Depois copie `backend/.env.example` para `backend/.env`.

Contas de teste: veja `contas-de-teste.ts` (paciente: CPF `52998224725`, senha `12345678`).

## Contas inativas (H01)

`07_conta_ativa.sql` adiciona `usuario.ativo`. Sem ele, o login e a consulta de sessão falham. Para desativar ou reativar: `UPDATE usuario SET ativo = false WHERE cpf = '...';` (e `true` para reativar). A sessão aberta de uma conta desativada deixa de valer na próxima requisição.

## Estoque e receitas (H11)

`08_estoque_receitas.sql` cria a sequência dos códigos de medicamento, impede medicamento repetido (mesmo nome e dosagem), guarda a justificativa da recusa da reserva e atualiza a view `web_reserva`. Em um banco que já existe, rode só ela, uma vez:

```bash
psql -h localhost -U postgres -d agenda_plus -v ON_ERROR_STOP=1 -f backend/database/08_estoque_receitas.sql
```

Se o comando falhar no índice `uq_medicamento_nome_dosagem`, o banco já tem medicamentos repetidos: junte-os antes de rodar de novo.

## Passo a passo manual (Windows/PowerShell)

Crie um banco local vazio chamado `agendabd`. A partir da raiz do repo, rode
os scripts em ordem. No PowerShell, substitua `psql` pelo caminho completo
de `psql.exe` se ele não estiver no PATH.

```powershell
psql -h localhost -U postgres -d agendabd -v ON_ERROR_STOP=1 -f backend/database/AgendaBD.sql
psql -h localhost -U postgres -d agendabd -v ON_ERROR_STOP=1 -f backend/database/03_web.sql
psql -h localhost -U postgres -d agendabd -v ON_ERROR_STOP=1 -f backend/database/04_agendamentos.sql
psql -h localhost -U postgres -d agendabd -v ON_ERROR_STOP=1 -f backend/database/06_reservas_medicamentos.sql
psql -h localhost -U postgres -d agendabd -v ON_ERROR_STOP=1 -f backend/database/07_conta_ativa.sql
psql -h localhost -U postgres -d agendabd -v ON_ERROR_STOP=1 -f backend/database/08_estoque_receitas.sql
```

Se o banco do TP2 já tiver o schema, aplique apenas as migrações pendentes, em ordem, uma vez cada.
Para um banco vazio, você pode importar o `INSERTS.sql` do TP2 entre os dois
scripts se quiser os dados de demonstração do trabalho. As contas de exemplo
precisam de CPF e redefinição de senha com hash scrypt para acessar a web.

No `backend/.env`, configure a conexão com seus valores locais.

```dotenv
PORT=3001
FRONTEND_URL=http://localhost:3000
DATABASE_URL=postgresql://usuario:senha@localhost:5432/agendabd
```

Instale as dependências dentro de `backend` com `npm install` e rode
`npm run dev`. Inicie o front-end em outro terminal e use
`http://localhost:3000` no navegador. Configure a URL da API no front-end para
`http://localhost:3001`. Use o mesmo hostname nos dois endereços para o cookie
de sessão funcionar.

Cadastre um paciente com CPF válido, CNS de 15 dígitos e senha de pelo menos
oito caracteres. Em seguida, entre com esse CPF e a senha. Verifique se a
página inicial mostra o nome do paciente e se o botão Sair encerra a sessão.


## Agendamentos

Se cadastro e login já funcionam, aplique somente a migração nova. Os
comandos a seguir devem ser executados dentro de `backend`.

```powershell
$psql = 'C:\Program Files\PostgreSQL\18\bin\psql.exe'
& $psql -h localhost -U postgres -d agendabd -v ON_ERROR_STOP=1 -f .\database\04_agendamentos.sql
```

Para testar em um banco local recém-criado, execute uma vez:

```powershell
npx tsx --env-file=.env database/dados-de-teste.ts
```

O comando cria uma clínica, um médico, um horário liberado para daqui a
sete dias e uma conta de secretaria. Anote o CPF e a senha exibidos no
terminal para usar no login da secretaria. O cadastro público continua
criando contas de paciente.

1. Entre como paciente, escolha o horário de teste e solicite-o.
2. Abra **Minhas solicitações** e confira se o pedido aparece como pendente.
   Reinicie o backend e confira novamente para verificar a persistência.
3. Entre com outra conta de paciente e confira se ela não vê o primeiro pedido.
4. Saia ou use outra janela de navegação para entrar como secretaria.
   Em **Solicitações**, confirme o pedido. O horário deixa de aparecer como
   disponível e o paciente passa a ver o pedido como confirmado.

Com `DATABASE_URL` definida, horários e solicitações são lidos e gravados no
PostgreSQL. As rotas de gerenciamento exigem sessão de secretaria.
Se a migração de agendamentos anterior já terminou com `COMMIT` e o arquivo
`04_agendamentos.sql` ainda definia as views diretamente, execute apenas a
correção de codificação a partir de `backend`:

```powershell
& $psql -h localhost -U postgres -d agendabd -v ON_ERROR_STOP=1 -f .\database\05_views_agendamentos.sql
```
## Cadastro de equipe

Para criar uma conta de administrador no banco local de teste, execute de
dentro de `backend`:

```powershell
npx tsx --env-file=.env database/dados-de-teste.ts --administrador
```

Entre com o CPF e a senha gerados. O login abre **Cadastro de equipe**.
Informe a data de nascimento e, para secretários, o salário. Essas colunas
são obrigatórias no esquema. O médico cadastrado aparece na lista de
profissionais do gerenciamento de horários, junto com sua especialidade.
Secretários cadastrados entram com o CPF e a senha definidos pelo
administrador. O cadastro fica restrito a sessões de administrador quando há
conexão PostgreSQL configurada.
## Reproduzir as contas de teste do grupo

Com as migrações aplicadas, execute dentro de `backend`:

```powershell
npx tsx --env-file=.env database/contas-de-teste.ts
```

Os acessos de teste estão em [AgendaPlus_Integracao_PostgreSQL.md](AgendaPlus_Integracao_PostgreSQL.md).
O script cria as contas ausentes e preserva as existentes. Para gerar uma
clínica e um horário de demonstração, use também o procedimento de
agendamentos acima.
## PostgreSQL compartilhado

Crie um PostgreSQL 18 remoto, com um banco vazio e uma URL direta com SSL.
Em um banco compartilhado de desenvolvimento, use apenas contas e dados
fictícios. Faça a cópia durante uma pausa nos cadastros locais para que
alterações feitas após a exportação também não precisem ser copiadas.

No computador com os dados atuais, execute de dentro de `backend`:

```powershell
.\database\migrar-banco-compartilhado.ps1
```

A URL remota é solicitada em um campo oculto. O script copia o esquema e
os registros do banco local para o remoto. As sessões anteriores ficam
de fora, então cada pessoa deve entrar de novo após trocar de banco.
Não aplique as migrações antes da cópia, pois ela já leva o esquema.

Cada integrante deve configurar o mesmo destino no `DATABASE_URL` de seu
`backend/.env` e reiniciar o backend. Compartilhe as credenciais de
conexão por um canal privado. O endereço do frontend e o da API podem
continuar locais em cada computador. Para verificar, cadastre uma conta em
um computador e entre com ela no outro.
