targetScope = 'resourceGroup'

@allowed([
  'pilot-recipient'
  'pilot-approval'
])
param name string
@secure()
param value string

resource vault 'Microsoft.KeyVault/vaults@2023-07-01' existing = {
  name: 'de-pilot-${uniqueString(resourceGroup().id)}'
}

resource pilotSecret 'Microsoft.KeyVault/vaults/secrets@2023-07-01' = {
  parent: vault
  name: name
  tags: {
    purpose: 'digitalestate-disposable-preview'
  }
  properties: {
    value: value
  }
}

output version string = last(split(pilotSecret.properties.secretUriWithVersion, '/'))
