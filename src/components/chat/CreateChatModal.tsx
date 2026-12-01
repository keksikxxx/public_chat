import { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ApiChat, ApiUser, chatsApi, usersApi } from "@/services/api";
import { UserSelector } from "./UserSelector";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { User, Users } from "lucide-react";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  currentUserId: string;
  onCreated: (chat: ApiChat) => void;
}

type Mode = "direct" | "group";

export function CreateChatModal({ open, onOpenChange, currentUserId, onCreated }: Props) {
  const [mode, setMode] = useState<Mode>("direct");
  const [users, setUsers] = useState<ApiUser[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setMode("direct");
    setSelected([]);
    setName("");
    setLoading(true);
    usersApi
  .list()
  .then((all) => {
    const filtered = all.filter((u) => {
      return String(u.id) !== String(currentUserId);
    });
    setUsers(filtered);
  })
  .catch((err) => {
    toast.error("Не удалось загрузить пользователей");
  })
  .finally(() => {
    setLoading(false);
  });
  }, [open, currentUserId]);

  const handleToggle = (userId: string) => {
    if (mode === "direct") {
      setSelected([userId]);
    } else {
      setSelected((prev) =>
        prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]
      );
    }
  };

  const handleModeChange = (next: Mode) => {
    setMode(next);
    setSelected([]);
  };

  const canSubmit =
    mode === "direct"
      ? selected.length === 1
      : selected.length >= 1 && name.trim().length > 0;

  const handleCreate = async () => {
    if (!canSubmit) return;
    setSubmitting(true);
    try {
      const payload = {
        type: mode,
        members: selected,
        ...(mode === "group" ? { name: name.trim() } : {}),
      };
      const chat = await chatsApi.create(payload);
      toast.success("Чат создан");
      onCreated(chat);
      onOpenChange(false);
    } catch (err) {
      toast.error("Не удалось создать чат");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Новый чат</DialogTitle>
          <DialogDescription>
            Выберите тип чата и участников
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => handleModeChange("direct")}
            className={cn(
              "flex flex-col items-center gap-2 p-3 rounded-md border transition-colors",
              mode === "direct"
                ? "border-primary bg-primary/5"
                : "border-border hover:bg-accent/50"
            )}
          >
            <User className="w-5 h-5" />
            <span className="text-sm font-medium">Личный чат</span>
          </button>
          <button
            type="button"
            onClick={() => handleModeChange("group")}
            className={cn(
              "flex flex-col items-center gap-2 p-3 rounded-md border transition-colors",
              mode === "group"
                ? "border-primary bg-primary/5"
                : "border-border hover:bg-accent/50"
            )}
          >
            <Users className="w-5 h-5" />
            <span className="text-sm font-medium">Групповой чат</span>
          </button>
        </div>

        {mode === "group" && (
          <Input
            placeholder="Название группы"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        )}

        {loading ? (
          <div className="py-6 text-center text-sm text-muted-foreground">
            Загрузка...
          </div>
        ) : (
          <UserSelector
            users={users}
            selected={selected}
            onToggle={handleToggle}
            multi={mode === "group"}
          />
        )}

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={submitting}>
            Отмена
          </Button>
          <Button onClick={handleCreate} disabled={!canSubmit || submitting}>
            {submitting ? "Создание..." : "Создать"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
