import { useState, FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { toast } from "sonner";
import { ShieldCheck } from "lucide-react";

export default function Register() {
  const { register, loading } = useAuth();
  const navigate = useNavigate();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();

    // Валидация имени пользователя
    const trimmedUsername = username.trim();
    if (trimmedUsername.length < 3) {
      toast.error("Имя пользователя должно быть не менее 3 символов");
      return;
    }

    // Проверка на допустимые символы (только латиница, цифры, подчеркивание, дефис)
    const usernameRegex = /^[a-zA-Z0-9_-]+$/;
    if (!usernameRegex.test(trimmedUsername)) {
      toast.error("Имя пользователя может содержать только латинские буквы, цифры, _ и -");
      return;
    }

    if (password.length < 6) {
      toast.error("Пароль должен быть не менее 6 символов");
      return;
    }

    try {
      await register(trimmedUsername, password);
      toast.success("Регистрация успешна. Ключи сохранены в браузере.");
      navigate("/login");
    } catch (err: any) {
      if (err.response?.status === 409 || err.response?.data?.error?.includes("already exists")) {
        toast.error("Пользователь с таким именем уже существует");
      } else {
        const msg = err instanceof Error ? err.message : "Ошибка регистрации";
        toast.error(msg);
      }
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-4">
      <Card className="w-full max-w-md p-8 shadow-[var(--shadow-elevated)]">
        <div className="flex flex-col items-center mb-6">
          <div className="w-14 h-14 rounded-2xl flex items-center justify-center mb-3" style={{ background: "var(--gradient-primary)" }}>
            <ShieldCheck className="w-7 h-7 text-primary-foreground" />
          </div>
          <h1 className="text-2xl font-semibold">Создать аккаунт</h1>
          <p className="text-sm text-muted-foreground mt-1 text-center">
            Мы сгенерируем RSA-ключи прямо в вашем браузере
          </p>
        </div>
        <form onSubmit={onSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="username">Имя пользователя</Label>
            <Input id="username" value={username} onChange={(e) => setUsername(e.target.value)} required autoComplete="username" />
            <p className="text-xs text-muted-foreground">
              Только латинские буквы, цифры, _ и - (минимум 3 символа)
            </p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="password">Пароль</Label>
            <Input id="password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="new-password" />
            <p className="text-xs text-muted-foreground">
              Минимум 6 символов
            </p>
          </div>
          <Button type="submit" className="w-full" disabled={loading}>
            {loading ? "Создаём ключи..." : "Зарегистрироваться"}
          </Button>
        </form>
        <p className="text-sm text-center text-muted-foreground mt-6">
          Уже есть аккаунт?{" "}
          <Link to="/login" className="text-primary hover:underline font-medium">Войти</Link>
        </p>
      </Card>
    </div>
  );
}
