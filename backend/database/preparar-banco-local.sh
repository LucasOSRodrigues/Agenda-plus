#!/usr/bin/env bash
# Cria do zero o banco LOCAL do Agenda+ e deixa tudo pronto para entrar no sistema.
# Uso (de qualquer pasta):  bash backend/database/preparar-banco-local.sh [nome_do_banco]
# Padrão: banco "agenda_plus", usuário "postgres", senha "postgres" (mude com PGPASSWORD=...).
# Não mexe em banco que já existe: se o nome estiver em uso, ele para e avisa.
set -euo pipefail

cd "$(dirname "$0")/../.."          # raiz do repositório
BANCO="${1:-agenda_plus}"
export PGPASSWORD="${PGPASSWORD:-postgres}"
PSQL=(psql -h localhost -U postgres -v ON_ERROR_STOP=1 -q)

if ! "${PSQL[@]}" -d postgres -Atc 'SELECT 1' >/dev/null 2>&1; then
  echo "Não consegui conectar no PostgreSQL (localhost, usuário postgres)."
  echo "Confira se ele está rodando: systemctl status postgresql"
  exit 1
fi

if "${PSQL[@]}" -d postgres -Atc "SELECT 1 FROM pg_database WHERE datname = '$BANCO'" | grep -q 1; then
  echo "O banco '$BANCO' já existe, então não mexi nele."
  echo "Para recomeçar do zero:  dropdb -h localhost -U postgres $BANCO   (e rode este script de novo)"
  exit 1
fi

echo "Criando o banco $BANCO..."
"${PSQL[@]}" -d postgres -c "CREATE DATABASE $BANCO"

# Ordem importa: cada script depende dos anteriores
for arquivo in AgendaBD 03_web 04_agendamentos 05_views_agendamentos 06_reservas_medicamentos 07_conta_ativa 08_estoque_receitas dados-horarios; do
  echo "Aplicando $arquivo.sql..."
  "${PSQL[@]}" -d "$BANCO" -f "backend/database/$arquivo.sql" || {
    echo "Falhou em $arquivo.sql. Apague o banco (dropdb -h localhost -U postgres $BANCO) e rode de novo."
    exit 1
  }
done

echo "Criando as contas de teste..."
cd backend
[ -d node_modules ] || npm install --silent
DATABASE_URL="postgresql://postgres:$PGPASSWORD@localhost:5432/$BANCO" npx tsx database/contas-de-teste.ts

echo
echo "Pronto. Confira se o backend/.env tem:"
echo "DATABASE_URL=postgresql://postgres:$PGPASSWORD@localhost:5432/$BANCO"
