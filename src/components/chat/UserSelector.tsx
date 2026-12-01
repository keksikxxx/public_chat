import { ApiUser } from "@/services/api";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";
import { Check } from "lucide-react";

interface Props {
  users: ApiUser[];
  selected: string[];
  onToggle: (userId: string) => void;
  multi?: boolean;
}

export function UserSelector({ users, selected, onToggle, multi = false }: Props) {
  if (!users || users.length === 0) {
    return (
      <div className="p-6 text-center text-sm text-muted-foreground">
        Нет доступных пользователей
      </div>
    );
  }

  return (
    <div className="max-h-72 overflow-y-auto border border-border rounded-md divide-y divide-border">
      {users.map((u) => {
        if (!u) return null;
        const isSelected = selected.includes(u.id);
        return (
          <button
            key={u.id}
            type="button"
            onClick={() => onToggle(u.id)}
            className={cn(
              "w-full flex items-center gap-3 px-3 py-2.5 text-left hover:bg-accent/50 transition-colors",
              isSelected && "bg-accent"
            )}
          >
            <Avatar className="h-9 w-9">
              <AvatarFallback className="bg-primary/10 text-primary text-sm font-semibold">
                {u.username?.slice(0, 2).toUpperCase() ?? '??'}
              </AvatarFallback>
            </Avatar>
            <div className="flex-1 min-w-0 truncate text-sm font-medium">{u.username}</div>
            {isSelected && (
              <div className="w-5 h-5 rounded-full bg-primary flex items-center justify-center">
                <Check className="w-3 h-3 text-primary-foreground" />
              </div>
            )}
            {!multi && !isSelected && (
              <div className="w-5 h-5 rounded-full border border-border" />
            )}
          </button>
        );
      })}
    </div>
  );
}
