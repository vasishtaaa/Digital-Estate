#!/usr/bin/env bash
set -euo pipefail

# Disposable runner only. Neither the history volume nor a writable checkpoint
# mount is ever given to the application images.
base=node:24-bookworm-slim
volume=$(docker volume create)
history=$(docker volume create)
trap 'docker volume rm "$volume" "$history" >/dev/null' EXIT

build_probe() {
  docker build --quiet --build-arg "GENERATION=$1" -f - . <<'DOCKERFILE'
FROM node:24-bookworm-slim
ARG GENERATION
LABEL fixture.generation=$GENERATION
WORKDIR /app
COPY src/lib/security/vault-checkpoint.ts src/lib/security/vault-envelope.ts src/lib/security/
COPY scripts/check-vault-host.mjs scripts/
USER node
ENTRYPOINT ["node", "scripts/check-vault-host.mjs"]
DOCKERFILE
}

custodian() {
  docker run --rm --network none --read-only --cap-drop ALL \
    -v "$history:/state" -v "$volume:/state/public" \
    -v "$PWD/src/lib/security:/app/src/lib/security:ro" \
    -v "$PWD/scripts:/app/scripts:ro" -w /app "$base" "$@"
}

# Synthetic proposals have no authority outside this isolated test.
fixture() {
  custodian node --input-type=module -e '
    import { writeFileSync } from "node:fs";
    import { checkpointDigest } from "./src/lib/security/vault-envelope.ts";
    const generation = Number(process.argv[1]);
    const pin = { scope: "test", generation, digest: String(generation).repeat(64), retained: [["a", "a".repeat(64)]] };
    writeFileSync("/state/" + generation + ".json", JSON.stringify(pin));
    console.log(checkpointDigest(pin));
  ' "$1"
}

probe() {
  docker run --rm --network none --read-only --user node --cap-drop ALL \
    -v "$volume:/etc/digitalestate:ro" "$2" "$1"
}

admit() {
  custodian node scripts/vault-custodian.mjs check /state "$1" "$2" || return 1
  probe "$1" "$2"
}

reject() {
  local reason=$1 result
  shift
  if result=$("$@" 2>&1); then
    echo "Unexpected checkpoint acceptance" >&2
    exit 1
  fi
  grep -Fq "$reason" <<<"$result" || { echo "$result" >&2; exit 1; }
}

first=$(build_probe 1)
second=$(build_probe 2)
old=$(fixture 1)
next=$(fixture 2)
reject "Missing or mismatched vault checkpoint" probe "$old" "$first"
custodian node scripts/vault-custodian.mjs bootstrap /state "$old" "$first" /state/1.json
admit "$old" "$first"
custodian node scripts/vault-custodian.mjs advance /state "$next" "$second" /state/2.json
reject "Custodian refused" admit "$old" "$first"
reject "Custodian refused" admit "$next" "$first"
reject "Missing or mismatched vault checkpoint" probe "$old" "$first"
admit "$next" "$second"

# Simulate restoring the public volume without rolling back the private ledger.
custodian sh -ec 'echo "$1" > /state/public/vault-release.sha256' sh "$old"
reject "Custodian refused" admit "$old" "$first"
reject "Custodian refused" admit "$next" "$second"
custodian node scripts/vault-custodian.mjs republish /state "$next" "$second"
admit "$next" "$second"
custodian sh -ec 'echo "$1" > /state/public/vault-release.sha256' sh "$(printf '%064d' 0 | tr 0 z)"
reject "Malformed vault checkpoint" probe "$next" "$second"
