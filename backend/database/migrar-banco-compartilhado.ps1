# Execute no computador que contém o agendabd local.
param(
    [string]$PgBin = 'C:\Program Files\PostgreSQL\18\bin',
    [string]$BancoLocal = 'agendabd',
    [string]$UsuarioLocal = 'postgres'
)

$ErrorActionPreference = 'Stop'
$psql = Join-Path $PgBin 'psql.exe'
$pgDump = Join-Path $PgBin 'pg_dump.exe'

$segredo = Read-Host 'Cole a URL direta do PostgreSQL compartilhado' -AsSecureString
$destino = [Net.NetworkCredential]::new('', $segredo).Password
$uri = [Uri]::new($destino)
if ($uri.Scheme -notin @('postgresql', 'postgres') -or
    !$uri.Host -or $uri.IsLoopback -or !$uri.AbsolutePath.Trim('/') -or
    $uri.Query -notmatch '[?&]sslmode=(require|verify-ca|verify-full)(&|$)') {
    throw 'Informe uma URL remota com nome do banco e SSL habilitado.'
}

# O destino deve ser novo. Os dados existentes e o banco local são preservados.
$dump = Join-Path ([IO.Path]::GetTempPath()) ("agenda-migracao-" + [Guid]::NewGuid().ToString('N') + '.sql')

try {
    $tabelas = & $psql --dbname=$destino -X -w -At -v ON_ERROR_STOP=1 -c "SELECT count(*) FROM pg_catalog.pg_tables WHERE schemaname = 'public';"
    if ($LASTEXITCODE -ne 0) { throw 'Falha ao conectar ao destino.' }
    if ($tabelas -ne '0') { throw 'O destino já contém tabelas. Use um banco vazio.' }

    & $pgDump -h localhost -p 5432 -U $UsuarioLocal -d $BancoLocal --format=plain --encoding=UTF8 --no-owner --no-privileges --exclude-table-data=public.sessao_web --file=$dump
    if ($LASTEXITCODE -ne 0) { throw 'Falha ao exportar o banco local.' }

    & $psql --dbname=$destino -X -w --single-transaction -v ON_ERROR_STOP=1 --file=$dump
    if ($LASTEXITCODE -ne 0) { throw 'Falha ao importar o banco compartilhado.' }

    & $psql --dbname=$destino -X -w -v ON_ERROR_STOP=1 -c 'SELECT (SELECT count(*) FROM usuario) AS usuarios, (SELECT count(*) FROM horario) AS horarios, (SELECT count(*) FROM solicitacao_agendamento) AS solicitacoes;'
    if ($LASTEXITCODE -ne 0) { throw 'Importação concluída. Falhou a leitura das contagens no destino.' }
} finally {
    if (Test-Path -LiteralPath $dump) { Remove-Item -LiteralPath $dump }
}
