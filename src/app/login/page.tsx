import { isDemoModeEnabled } from "@/lib/config";
import LoginForm from "./login-form";

export default function LoginPage() {
  return <LoginForm demoEnabled={isDemoModeEnabled()} />;
}
