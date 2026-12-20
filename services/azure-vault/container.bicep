targetScope = 'resourceGroup'

param location string = resourceGroup().location
@description('Full public registry image reference with immutable sha256 digest')
param image string = 'docker.io/library/node@sha256:1e2a191da7ef812346099744c3eabe9206ad21fdde53e9c2f5d2eaa76aeb60e0'
@secure()
param serviceBundle object
param bundleDigest string
param activeId string
@secure()
param testProposal string
@secure()
param testEnvelope string

resource identity 'Microsoft.ManagedIdentity/userAssignedIdentities@2023-01-31' existing = {
  name: 'de-pilot-reader'
}
resource vault 'Microsoft.KeyVault/vaults@2023-07-01' existing = {
  name: 'de-pilot-${uniqueString(resourceGroup().id)}'
}
resource environment 'Microsoft.App/managedEnvironments@2025-01-01' = {
  name: 'de-pilot-env'
  location: location
  properties: {}
}
resource app 'Microsoft.App/containerApps@2025-01-01' = {
  name: 'de-vault-probe'
  location: location
  identity: {
    type: 'UserAssigned'
    userAssignedIdentities: {
      '${identity.id}': {}
    }
  }
  properties: {
    environmentId: environment.id
    configuration: {
      activeRevisionsMode: 'Single'
      ingress: {
        external: true
        allowInsecure: false
        targetPort: 8787
      }
      secrets: concat(map(items(serviceBundle), chunk => { name: toLower(chunk.key), value: chunk.value }), [
        { name: 'proposal', value: testProposal }
        { name: 'envelope', value: testEnvelope }
      ])
    }
    template: {
      scale: { minReplicas: 0, maxReplicas: 1 }
      containers: [
        {
          name: 'probe'
          image: image
          command: [
            'node'
            '--input-type=module'
            '-e'
            '''
import { mkdtempSync, writeFileSync } from 'node:fs';
import { brotliDecompressSync } from 'node:zlib';
import { createHash } from 'node:crypto';
if (process.getuid() === 0) {
  process.setgroups([]);
  process.setgid('node');
  process.setuid('node');
}
const data = Object.keys(process.env).filter(k => /^PART[0-9]+$/.test(k)).sort().map(k => process.env[k]).join('');
const code = brotliDecompressSync(Buffer.from(data, 'base64'));
if (createHash('sha256').update(code).digest('hex') !== process.env.BUNDLE_DIGEST) throw new Error('Pilot checksum mismatch');
const dir = mkdtempSync('/tmp/probe-');
writeFileSync(dir+'/probe.mjs', code);
writeFileSync(dir+'/proposal.json', process.env.TEST_PROPOSAL);
writeFileSync(dir+'/VAULT_SEALED_RING', process.env.TEST_ENVELOPE);
process.env.PILOT_DIR = dir;
await import(dir+'/probe.mjs');
'''
          ]
          resources: { cpu: json('0.25'), memory: '0.5Gi' }
          env: concat(map(items(serviceBundle), chunk => { name: chunk.key, secretRef: toLower(chunk.key) }), [
            { name: 'TEST_PROPOSAL', secretRef: 'proposal' }
            { name: 'TEST_ENVELOPE', secretRef: 'envelope' }
            { name: 'BUNDLE_DIGEST', value: bundleDigest }
            { name: 'AZURE_VAULT_NAME', value: vault.name }
            { name: 'AZURE_CLIENT_ID', value: identity.properties.clientId }
            { name: 'TEST_ACTIVE_ID', value: activeId }
          ])
        }
      ]
    }
  }
}
output hostname string = app.properties.configuration.ingress.fqdn
