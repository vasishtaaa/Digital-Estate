// Never allow HTTP input to select a vault, secret name, or historical version.
export function azureStore(client) {
  return {
    async current() {
      const { value, properties } = await client.getSecret("pilot-approval");
      const approval = JSON.parse(value);
      if (!properties.version || !/^[a-f0-9]{32}$/i.test(approval.recipientVersion ?? "")) {
        throw new Error("Invalid pilot approval");
      }
      return { ...approval, version: properties.version };
    },
    async privateKey(approval) {
      const secret = await client.getSecret("pilot-recipient");
      if (!secret.value || secret.properties.version !== approval.recipientVersion) {
        throw new Error("Recipient version mismatch");
      }
      return secret.value;
    },
  };
}
