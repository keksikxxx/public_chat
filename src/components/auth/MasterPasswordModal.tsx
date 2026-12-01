import { useState, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Eye, EyeOff, Loader2 } from "lucide-react";

interface MasterPasswordModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: "create" | "unlock";
  onSubmit: (password: string) => Promise<void>;
  error?: string;
}

export function MasterPasswordModal({
  open,
  onOpenChange,
  mode,
  onSubmit,
  error,
}: MasterPasswordModalProps) {
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [validationError, setValidationError] = useState("");

  useEffect(() => {
  }, [open, mode, error]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError("");


    if (password.length < 8) {
      setValidationError("Мастер-пароль должен содержать минимум 8 символов");
      return;
    }

    if (mode === "create" && password !== confirmPassword) {
      setValidationError("Пароли не совпадают");
      return;
    }

    setLoading(true);
    try {
      await onSubmit(password);
      setPassword("");
      setConfirmPassword("");
    } catch (err) {

    } finally {
      setLoading(false);
    }
  };

  const handleClose = () => {
    if (!loading) {
      setPassword("");
      setConfirmPassword("");
      setValidationError("");
      onOpenChange(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent
        className="sm:max-w-md w-[95vw] max-h-[90vh] overflow-y-auto"
        onPointerDownOutside={(e) => loading && e.preventDefault()}
        onEscapeKeyDown={(e) => loading && e.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle>
            {mode === "create" ? "Создайте мастер-пароль" : "Введите мастер-пароль"}
          </DialogTitle>
          <DialogDescription>
            {mode === "create"
              ? "Мастер-пароль защищает ваши ключи шифрования и позволяет использовать чат на разных устройствах. Запомните его — без него невозможно восстановить доступ к сообщениям."
              : "Введите мастер-пароль для восстановления ваших ключей шифрования."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="master-password">
              {mode === "create" ? "Мастер-пароль" : "Мастер-пароль"}
            </Label>
            <div className="relative">
              <Input
                id="master-password"
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Минимум 8 символов"
                disabled={loading}
                autoComplete="off"
                className="pr-10"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                disabled={loading}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {mode === "create" && (
            <div className="space-y-2">
              <Label htmlFor="confirm-password">Подтвердите мастер-пароль</Label>
              <Input
                id="confirm-password"
                type={showPassword ? "text" : "password"}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Повторите пароль"
                disabled={loading}
                autoComplete="off"
              />
            </div>
          )}

          {(validationError || error) && (
            <p className="text-sm text-destructive">{validationError || error}</p>
          )}

          <div className="flex gap-3">
            <Button
              type="button"
              variant="outline"
              onClick={handleClose}
              disabled={loading}
              className="flex-1"
            >
              Отмена
            </Button>
            <Button type="submit" disabled={loading} className="flex-1">
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Обработка...
                </>
              ) : mode === "create" ? (
                "Создать"
              ) : (
                "Разблокировать"
              )}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
