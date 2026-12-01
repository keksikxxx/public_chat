import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { ApiMessage } from "@/services/api";
import { useEncryption } from "@/hooks/useEncryption";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Pencil, Trash2, Check, X } from "lucide-react";

interface Props {
  message: ApiMessage;
  isOwn: boolean;
  senderName: string;
  senderAvatarUrl?: string;
  onDelete: (id: string) => void;
  onEdit: (id: string, newPlaintext: string) => Promise<void>;
}

export function MessageBubble({ message, isOwn, senderName, senderAvatarUrl, onDelete, onEdit }: Props) {
  const { decrypt } = useEncryption();
  const [text, setText] = useState<string>("…");
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");

  useEffect(() => {
    let cancelled = false;
    decrypt(message.ciphertext).then((t) => {
      if (!cancelled) {
        setText(t);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [message.ciphertext, decrypt]);

  const time = new Date(message.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

  const startEdit = () => {
    setDraft(text);
    setEditing(true);
  };

  const submitEdit = async () => {
    if (!draft.trim()) return;
    await onEdit(message.id, draft.trim());
    setEditing(false);
  };

  const initials = senderName.slice(0, 2).toUpperCase();

  return (
    <div className={cn("flex w-full mb-2 group", isOwn ? "justify-end" : "justify-start")}>
      <div className={cn("max-w-[75%] flex gap-2", isOwn ? "flex-row-reverse" : "flex-row")}>
        {!isOwn && (
          <Avatar className="h-8 w-8 mt-1">
            {senderAvatarUrl ? (
              <AvatarImage src={senderAvatarUrl} alt={senderName} />
            ) : null}
            <AvatarFallback className="bg-primary/10 text-primary text-xs font-semibold">
              {initials}
            </AvatarFallback>
          </Avatar>
        )}
        <div className={cn("flex flex-col", isOwn ? "items-end" : "items-start")}>
          {!isOwn && <div className="text-xs text-muted-foreground mb-1 px-3">{senderName}</div>}
          <div className="flex items-end gap-2">
            {isOwn && !editing && (
              <div className="opacity-0 group-hover:opacity-100 transition flex gap-1">
                <button onClick={startEdit} className="p-1 rounded hover:bg-accent" title="Редактировать">
                  <Pencil className="w-3.5 h-3.5 text-muted-foreground" />
                </button>
                <button onClick={() => onDelete(message.id)} className="p-1 rounded hover:bg-destructive/10" title="Удалить">
                  <Trash2 className="w-3.5 h-3.5 text-destructive" />
                </button>
              </div>
            )}
            <div
              className={cn(
                "px-4 py-2 rounded-2xl shadow-[var(--shadow-bubble)] break-words",
                isOwn
                  ? "bg-chat-own text-chat-own-foreground rounded-br-md"
                  : "bg-chat-other text-chat-other-foreground rounded-bl-md"
              )}
            >
              {editing ? (
                <div className="flex items-center gap-2 min-w-[200px]">
                  <Input
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    className="h-8 bg-background text-foreground"
                    onKeyDown={(e) => e.key === "Enter" && submitEdit()}
                  />
                  <Button size="icon" variant="ghost" onClick={submitEdit} className="h-7 w-7">
                    <Check className="w-4 h-4" />
                  </Button>
                  <Button size="icon" variant="ghost" onClick={() => setEditing(false)} className="h-7 w-7">
                    <X className="w-4 h-4" />
                  </Button>
                </div>
              ) : (
                <div className="whitespace-pre-wrap text-sm">{text}</div>
              )}
              <div className={cn("text-[10px] mt-1 opacity-70", isOwn ? "text-right" : "text-left")}>
                {time}
                {message.edited && " · изм."}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
