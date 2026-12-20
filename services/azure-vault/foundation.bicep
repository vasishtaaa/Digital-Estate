targetScope = 'resourceGroup'

param location string = resourceGroup().location

resource vault 'Microsoft.KeyVault/vaults@2023-07-01' = {
  name: 'de-pilot-${uniqueString(resourceGroup().id)}'
  location: location
  properties: {
    tenantId: tenant().tenantId
    sku: { family: 'A', name: 'standard' }
    enableRbacAuthorization: true
    enableSoftDelete: true
    softDeleteRetentionInDays: 7
    enablePurgeProtection: true
  }
}

resource identity 'Microsoft.ManagedIdentity/userAssignedIdentities@2023-01-31' = {
  name: 'de-pilot-reader'
  location: location
}

// The dedicated vault must contain only disposable pilot secrets.
var reader = subscriptionResourceId('Microsoft.Authorization/roleDefinitions', '4633458b-17de-408a-b874-0445c86b69e6')
resource access 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(vault.id, identity.id, reader)
  scope: vault
  properties: {
    roleDefinitionId: reader
    principalId: identity.properties.principalId
    principalType: 'ServicePrincipal'
  }
}

output vaultName string = vault.name
output clientId string = identity.properties.clientId
