import { useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { useSocket } from "@/hooks/useSocket";
import { ApiChat, chatsApi } from "@/services/api";
import { ChatList } from "@/components/chat/ChatList";
import { ChatWindow } from "@/components/chat/ChatWindow";
import { Button } from "@/components/ui/button";
import { LogOut, MessageCircle, Plus } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { toast } from "sonner";
import { CreateChatModal } from "@/components/chat/CreateChatModal";
import { AvatarModal } from "@/components/chat/AvatarModal";
import { cn } from "@/lib/utils";

export default function Chat() {
  const { user, logout, updateUser } = useAuth();
  const { socket, connected } = useSocket();
  const [chats, setChats] = useState<ApiChat[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [onlineUsers, setOnlineUsers] = useState<Set<string>>(new Set());
  const [createOpen, setCreateOpen] = useState(false);
  const [avatarModalOpen, setAvatarModalOpen] = useState(false);
  const [unreadCounts, setUnreadCounts] = useState<Record<string, number>>({});

  useEffect(() => {
    if (!user) return;
    chatsApi
      .list()
      .then((loadedChats) => {
        setChats(loadedChats);

        if (socket && connected) {
          loadedChats.forEach((chat) => {
            socket.emit('join_chat', { chatId: chat.id });
          });
        }
      })
      .catch(() => toast.error("Не удалось загрузить чаты"));
  }, [user, socket, connected]);


  useEffect(() => {
    if (!socket || !connected || chats.length === 0) return;
    chats.forEach((chat) => {
      socket.emit('join_chat', { chatId: chat.id });
    });
  }, [socket, connected, chats.length]); // Следим за подключением и количеством чатов

  useEffect(() => {
    if (!socket) return;


    const onOnline = ({ userId }: { userId: string }) => {
      setOnlineUsers((prev) => new Set(prev).add(userId));
    };
    const onOffline = ({ userId }: { userId: string }) => {
      setOnlineUsers((prev) => {
        const next = new Set(prev);
        next.delete(userId);
        return next;
      });
    };
    const onPresence = ({ userIds }: { userIds: string[] }) => {
      setOnlineUsers(new Set(userIds));
    };


    const onNewMessage = (msg: any) => {


      setChats((prev) => {
        const chatExists = prev.some((chat) => String(chat.id) === String(msg.chatId));

        if (!chatExists) {

          chatsApi.list().then((loadedChats) => {
            setChats(loadedChats);

            if (socket && connected) {
              loadedChats.forEach((chat) => {
                socket.emit('join_chat', { chatId: chat.id });
              });
            }
          }).catch(() => {
          });
          return prev;
        }

        const updated = prev.map((chat) => {
          if (String(chat.id) === String(msg.chatId)) {
            return {
              ...chat,
              lastMessage: {
                ciphertext: msg.ciphertexts,
                createdAt: msg.createdAt
              }
            };
          }
          return chat;
        });
        return updated;
      });


      setSelectedId((currentSelectedId) => {
        if (String(msg.chatId) !== String(currentSelectedId)) {
          setUnreadCounts((prev) => {
            const newCounts = {
              ...prev,
              [msg.chatId]: (prev[msg.chatId] || 0) + 1
            };
            return newCounts;
          });


          toast.info("Новое сообщение", {
            description: "У вас новое непрочитанное сообщение"
          });
        } else {
        }
        return currentSelectedId;
      });
    };

    socket.on("user:online", onOnline);
    socket.on("user:offline", onOffline);
    socket.on("presence:list", onPresence);
    socket.on("message:receive", onNewMessage);


    const onAvatarUpdated = ({ userId, avatarUrl }: { userId: string; avatarUrl: string }) => {


      setChats((prev) => prev.map((chat) => ({
        ...chat,
        members: chat.members?.map((member) =>
          String(member.id) === String(userId)
            ? { ...member, avatarUrl }
            : member
        )
      })));


      if (user && String(user.id) === String(userId)) {
        updateUser({ avatarUrl });
      }
    };

    socket.on("user:avatar-updated", onAvatarUpdated);

    return () => {
      socket.off("user:online", onOnline);
      socket.off("user:offline", onOffline);
      socket.off("presence:list", onPresence);
      socket.off("message:receive", onNewMessage);
      socket.off("user:avatar-updated", onAvatarUpdated);
    };
  }, [socket]);


  useEffect(() => {
    if (selectedId) {
      setUnreadCounts((prev) => ({
        ...prev,
        [selectedId]: 0
      }));
    }
  }, [selectedId]);


  const handleLeaveChat = async (chatId: string) => {
    try {
      await chatsApi.leave(chatId);
      setChats((prev) => prev.filter((c) => c.id !== chatId));
      if (selectedId === chatId) {
        setSelectedId(null);
      }
      toast.success("Вы вышли из чата");
    } catch (error) {
      toast.error("Не удалось выйти из чата");
    }
  };

  const handleDeleteChat = async (chatId: string) => {
    try {
      await chatsApi.delete(chatId);
      setChats((prev) => prev.filter((c) => c.id !== chatId));
      if (selectedId === chatId) {
        setSelectedId(null);
      }
      toast.success("Чат удален");
    } catch (error) {
      toast.error("Не удалось удалить чат");
    }
  };


  useEffect(() => {
    if (!socket) return;


    const onChatDeleted = ({ chatId }: { chatId: string }) => {
      setChats((prev) => {
        const filtered = prev.filter((c) => String(c.id) !== String(chatId));
        return filtered;
      });
      setSelectedId((prevSelected) => {
        if (String(prevSelected) === String(chatId)) {
          return null;
        }
        return prevSelected;
      });
      toast.info("Чат был удален");
    };

    socket.on("chat:deleted", onChatDeleted);

    return () => {
      socket.off("chat:deleted", onChatDeleted);
    };
  }, [socket]);

  if (!user) return <Navigate to="/login" replace />;

  const selected = chats.find((c) => c.id === selectedId) ?? null;

  const handleAvatarUpdated = (avatarUrl: string | null) => {
    updateUser({ avatarUrl: avatarUrl || undefined });


    chatsApi.list().then((loadedChats) => {
      setChats(loadedChats);
    }).catch((err) => {
    });
  };

  return (
    <div className="h-[100dvh] flex bg-background overflow-hidden">
      {/* Sidebar - скрывается на мобильных когда выбран чат */}
      <aside className={cn(
        "w-full md:w-80 border-r border-border bg-chat-sidebar flex flex-col",
        selectedId && "hidden md:flex"
      )}>
        <header className="h-16 px-4 flex items-center gap-3 border-b border-border">
          <button
            onClick={() => setAvatarModalOpen(true)}
            className="relative group"
          >
            <Avatar className="h-10 w-10 cursor-pointer transition-opacity group-hover:opacity-80">
              {user.avatarUrl ? (
                <AvatarImage src={user.avatarUrl} alt={user.username} />
              ) : null}
              <AvatarFallback className="bg-primary text-primary-foreground font-semibold">
                {user.username.slice(0, 2).toUpperCase()}
              </AvatarFallback>
            </Avatar>
          </button>
          <div className="flex-1 min-w-0">
            <div className="font-semibold truncate">{user.username}</div>
            <div className="text-xs text-muted-foreground flex items-center gap-1">
              <span className={`w-2 h-2 rounded-full ${connected ? "bg-success" : "bg-muted-foreground"}`} />
              {connected ? "онлайн" : "не подключено"}
            </div>
          </div>
          <Button size="icon" variant="ghost" onClick={logout} title="Выйти">
            <LogOut className="w-4 h-4" />
          </Button>
        </header>
        <div className="px-3 py-2 border-b border-border">
          <Button
            variant="outline"
            className="w-full justify-start gap-2"
            onClick={() => setCreateOpen(true)}
          >
            <Plus className="w-4 h-4" />
            Новый чат
          </Button>
        </div>
        <ChatList
          chats={chats}
          selectedId={selectedId}
          onSelect={setSelectedId}
          onlineUsers={onlineUsers}
          currentUserId={user.id}
          unreadCounts={unreadCounts}
          onLeaveChat={handleLeaveChat}
          onDeleteChat={handleDeleteChat}
        />
      </aside>

      <CreateChatModal
        open={createOpen}
        onOpenChange={setCreateOpen}
        currentUserId={user.id}
        onCreated={(chat) => {
          setChats((prev) =>
            prev.some((c) => c.id === chat.id) ? prev : [chat, ...prev]
          );
          setSelectedId(chat.id);
          chatsApi.list().then(setChats).catch(() => {});
        }}
      />

      <AvatarModal
        open={avatarModalOpen}
        onOpenChange={setAvatarModalOpen}
        currentAvatarUrl={user.avatarUrl}
        username={user.username}
        onAvatarUpdated={handleAvatarUpdated}
      />

      {/* Main - на мобильных занимает весь экран когда выбран чат */}
      {selected ? (
        <div className={cn(
          "flex-1 flex flex-col",
          selectedId && "w-full md:w-auto"
        )}>
          <ChatWindow
            chat={selected}
            socket={socket}
            onlineUsers={onlineUsers}
            onBack={() => setSelectedId(null)}
          />
        </div>
      ) : (
        <div className="flex-1 flex flex-col items-center justify-center bg-chat-bg text-center p-8 hidden md:flex">
          <div className="w-20 h-20 rounded-3xl flex items-center justify-center mb-4" style={{ background: "var(--gradient-primary)" }}>
            <MessageCircle className="w-10 h-10 text-primary-foreground" />
          </div>
          <h2 className="text-xl font-semibold mb-2">Secure Chat</h2>
          <p className="text-muted-foreground max-w-sm">
            Выберите чат слева. Все сообщения шифруются end-to-end в вашем браузере.
          </p>
        </div>
      )}
    </div>
  );
}
