declare module "nodemailer" {
  interface Transport {
    sendMail(mail: { from: string; to: string; subject: string; text: string }): Promise<unknown>;
  }
  const nodemailer: {
    createTransport(options: { jsonTransport: true } | {
      host: string; port: number; secure: boolean; requireTLS: boolean;
      auth: { user: string; pass: string }; connectionTimeout: number; socketTimeout: number;
    }): Transport;
  };
  export default nodemailer;
}
