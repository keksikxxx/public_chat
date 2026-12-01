import { useEffect, useRef, useState, FormEvent } from "react";
import { ApiChat, ApiMessage, chatsApi, messagesApi } from "@/services/api";
import { useEncryption } from "@/hooks/useEncryption";
import { useAuth } from "@/hooks/useAuth";
import { Socket } from "socket.io-client";
import { MessageBubble } from "./MessageBubble";
import { MembersDialog } from "./MembersDialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Send, Users, Lock, ArrowLeft } from "lucide-react";
import { toast } from "sonner";

interface Props {
  chat: ApiChat;
  socket: Socket | null;
  onlineUsers: Set<string>;
  onBack?: () => void;
}

export function ChatWindow({ chat, socket, onlineUsers, onBack }: Props) {
  const { user, keysUnlocked } = useAuth();
  const { encryptForUsers, encryptForUser } = useEncryption();
  const [messages, setMessages] = useState<ApiMessage[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [membersOpen, setMembersOpen] = useState(false);
  const [currentMembers, setCurrentMembers] = useState(chat.members ?? []);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);


    if (socket) {
      socket.emit('join_chat', { chatId: chat.id });
    } else {
    }

    chatsApi
      .messages(chat.id)
      .then((m) => {
        if (!cancelled) {

          const messagesWithCiphertext = m.map(msg => {
            const ciphertexts = msg.ciphertexts as any;
            const userId = user?.id;

            const userCiphertext = ciphertexts?.[userId] ||
                                  ciphertexts?.[String(userId)] ||
                                  ciphertexts?.[Number(userId)] ||
                                  null;
            return {
              ...msg,
              ciphertext: userCiphertext
            };
          });
          setMessages(messagesWithCiphertext);
        }
      })
      .catch(() => toast.error("Не удалось загрузить сообщения"))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;

      if (socket) {
        socket.emit('leave_chat', { chatId: chat.id });
      }
    };
  }, [chat.id, socket, user?.id, keysUnlocked]);

  useEffect(() => {
    if (!socket) return;
    const onReceive = (msg: ApiMessage & { recipientId?: string }) => {

      if (msg.chatId !== chat.id) {
        return;
      }


      const ciphertexts = msg.ciphertexts as any;
      const userId = user?.id;


      const userCiphertext = ciphertexts?.[userId] ||
                            ciphertexts?.[String(userId)] ||
                            ciphertexts?.[Number(userId)] ||
                            null;

      const messageWithCiphertext = {
        ...msg,
        ciphertext: userCiphertext
      };

      setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, messageWithCiphertext]));
    };
    const onDeleted = ({ id, chatId }: { id: string; chatId: string }) => {
      if (String(chatId) !== String(chat.id)) {
        return;
      }
      setMessages((prev) => prev.filter((m) => String(m.id) !== String(id)));
    };
    const onEdited = (msg: ApiMessage) => {
      if (msg.chatId !== chat.id) return;


      const ciphertexts = msg.ciphertexts as any;
      const userId = user?.id;
      const userCiphertext = ciphertexts?.[userId] ||
                            ciphertexts?.[String(userId)] ||
                            ciphertexts?.[Number(userId)] ||
                            null;

      const messageWithCiphertext = {
        ...msg,
        ciphertext: userCiphertext,
        edited: true
      };

      setMessages((prev) => prev.map((m) => (m.id === msg.id ? messageWithCiphertext : m)));
    };
    const onMemberAdded = ({ chatId, members }: { chatId: string; members: any[] }) => {
      if (String(chatId) !== String(chat.id)) {
        return;
      }
      if (members && Array.isArray(members)) {
        setCurrentMembers(members);
      }
    };
    const onMemberKicked = ({ chatId, members }: { chatId: string; members: any[] }) => {
      if (String(chatId) !== String(chat.id)) {
        return;
      }
      if (members && Array.isArray(members)) {
        setCurrentMembers(members);
      }
    };
    const onAvatarUpdated = ({ chatId, avatarUrl }: { chatId: string; avatarUrl: string | null }) => {
      if (String(chatId) !== String(chat.id)) {
        return;
      }
      chat.avatarUrl = avatarUrl ?? undefined;
    };
    socket.on("message:receive", onReceive);
    socket.on("message:deleted", onDeleted);
    socket.on("message:edited", onEdited);
    socket.on("member:added", onMemberAdded);
    socket.on("member:kicked", onMemberKicked);
    socket.on("chat:avatar-updated", onAvatarUpdated);
    return () => {
      socket.off("message:receive", onReceive);
      socket.off("message:deleted", onDeleted);
      socket.off("message:edited", onEdited);
      socket.off("member:added", onMemberAdded);
      socket.off("member:kicked", onMemberKicked);
      socket.off("chat:avatar-updated", onAvatarUpdated);
    };
  }, [socket, chat.id]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages]);

  const otherMember = !chat.isGroup ? currentMembers?.find((m) => String(m.id) !== String(user?.id)) : null;
  const headerOnline = otherMember ? onlineUsers.has(otherMember.id) : false;
  const displayName = chat.isGroup ? (chat.name || 'Group Chat') : (otherMember?.username ?? 'Unknown');
  const displayInitials = displayName.slice(0, 2).toUpperCase();
  const displayAvatarUrl = !chat.isGroup ? otherMember?.avatarUrl : undefined;

  const members = currentMembers ?? [];

  const handleSend = async (e: FormEvent) => {
    e.preventDefault();
    const text = input.trim();
    if (!text || !socket || !user) return;

    try {
      const recipients = currentMembers.map((m) => m.id);
      const encryptedByUser = await encryptForUsers(recipients, text);
      socket.emit("message:send", {
        chatId: chat.id,
        ciphertexts: encryptedByUser,
      });
      setInput("");
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : String(err);
      toast.error(`Не удалось отправить сообщение: ${errorMessage}`);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await messagesApi.delete(id);
      setMessages((prev) => prev.filter((m) => m.id !== id));
    } catch {
      toast.error("Не удалось удалить");
    }
  };

  const handleEdit = async (id: string, newText: string) => {
    if (!user) return;
    try {

      const recipients = currentMembers.map((m) => m.id);
      const encryptedByUser = await encryptForUsers(recipients, newText);

      const updated = await messagesApi.edit(id, encryptedByUser);


      const ciphertexts = updated.ciphertexts as any;
      const userId = user.id;
      const userCiphertext = ciphertexts?.[userId] ||
                            ciphertexts?.[String(userId)] ||
                            ciphertexts?.[Number(userId)] ||
                            null;

      setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, ciphertext: userCiphertext, edited: true } : m)));
    } catch (err) {
      toast.error("Не удалось изменить");
    }
  };

  return (
    <div className="flex-1 flex flex-col bg-chat-bg min-w-0 h-full">
      <header className="h-14 md:h-16 border-b border-border bg-card flex items-center px-3 md:px-4 gap-2 md:gap-3 flex-shrink-0">
        {/* Кнопка "Назад" для мобильных */}
        {onBack && (
          <Button
            variant="ghost"
            size="icon"
            onClick={onBack}
            className="md:hidden"
          >
            <ArrowLeft className="h-5 w-5" />
          </Button>
        )}

        <Avatar className="h-10 w-10 cursor-pointer" onClick={() => chat.isGroup && setMembersOpen(true)}>
          {chat.isGroup ? (
            <>
              {chat.avatarUrl ? (
                <AvatarImage src={chat.avatarUrl} alt={displayName} />
              ) : null}
              <AvatarFallback className="bg-primary/10 text-primary font-semibold">
                <Users className="h-5 w-5" />
              </AvatarFallback>
            </>
          ) : (
            <>
              {displayAvatarUrl ? (
                <AvatarImage src={displayAvatarUrl} alt={displayName} />
              ) : null}
              <AvatarFallback className="bg-primary/10 text-primary font-semibold">
                {displayInitials}
              </AvatarFallback>
            </>
          )}
        </Avatar>
        <div className="flex-1 min-w-0">
          <div className="font-semibold truncate">{displayName}</div>
          <div className="text-xs text-muted-foreground flex items-center gap-1">
            {chat.isGroup ? (
              <button
                onClick={() => setMembersOpen(true)}
                className="hover:text-foreground transition-colors cursor-pointer hover:underline"
              >
                {currentMembers.length} {currentMembers.length === 1 ? 'участник' : currentMembers.length < 5 ? 'участника' : 'участников'}
              </button>
            ) : (
              <>
                <span className={headerOnline ? "text-success" : ""}>
                  {headerOnline ? "● в сети" : "○ не в сети"}
                </span>
              </>
            )}
          </div>
        </div>
        <div className="flex items-center gap-1 text-xs text-muted-foreground">
          <Lock className="w-3.5 h-3.5" /> E2E
        </div>
      </header>

      <div ref={scrollRef} className="flex-1 overflow-y-auto scrollbar-thin px-3 md:px-4 py-3 md:py-4">
        {loading && <div className="text-center text-sm text-muted-foreground">Загрузка...</div>}
        {!loading && messages.length === 0 && (
          <div className="text-center text-sm text-muted-foreground mt-10">
            Нет сообщений. Напишите первым!
          </div>
        )}
        {messages.map((m) => {
          const sender = members.find((u) => String(u.id) === String(m.senderId));
          return (
            <MessageBubble
              key={m.id}
              message={m}
              isOwn={m.senderId === user?.id}
              senderName={sender?.username ?? "Пользователь"}
              senderAvatarUrl={sender?.avatarUrl}
              onDelete={handleDelete}
              onEdit={handleEdit}
            />
          );
        })}
      </div>

      <form onSubmit={handleSend} className="p-2 md:p-3 border-t border-border bg-card flex gap-2 flex-shrink-0">
        <Input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Написать сообщение..."
          className="flex-1"
          autoComplete="off"
        />
        <Button type="submit" size="icon" disabled={!input.trim()}>
          <Send className="w-4 h-4" />
        </Button>
      </form>

      <MembersDialog
        open={membersOpen}
        onOpenChange={setMembersOpen}
        members={currentMembers}
        onlineUsers={onlineUsers}
        chatId={chat.id}
        isCreator={String(chat.createdBy) === String(user?.id)}
        currentUserId={user?.id ?? ''}
        onMembersUpdate={(newMembers) => {
          setCurrentMembers(newMembers);
        }}
        chatAvatarUrl={chat.avatarUrl}
        onAvatarUpdate={(avatarUrl) => {
          chat.avatarUrl = avatarUrl ?? undefined;
        }}
      />
    </div>
  );
}
