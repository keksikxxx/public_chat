  import { ApiChat } from "@/services/api";
  import { cn } from "@/lib/utils";
  import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
  import { Users, MoreVertical, LogOut, Trash2 } from "lucide-react";
  import { Badge } from "@/components/ui/badge";
  import { useEffect, useState } from "react";
  import { useEncryption } from "@/hooks/useEncryption";
  import { useAuth } from "@/hooks/useAuth";
  import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
  } from "@/components/ui/dropdown-menu";
  import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
  } from "@/components/ui/alert-dialog";

  interface Props {
    chats: ApiChat[];
    selectedId: string | null;
    onSelect: (id: string) => void;
    onlineUsers: Set<string>;
    currentUserId: string;
    unreadCounts: Record<string, number>;
    onLeaveChat: (chatId: string) => void;
    onDeleteChat: (chatId: string) => void;
  }

  export function ChatList({ chats, selectedId, onSelect, onlineUsers, currentUserId, unreadCounts, onLeaveChat, onDeleteChat }: Props) {

    const { decrypt } = useEncryption();
    const { user, keysUnlocked } = useAuth();
    const [lastMessages, setLastMessages] = useState<Record<string, string>>({});
    const [confirmAction, setConfirmAction] = useState<{ type: 'leave' | 'delete', chatId: string, chatName: string } | null>(null);


    useEffect(() => {
      chats.forEach(async (chat) => {
        if (chat.lastMessage) {
          const ciphertexts = chat.lastMessage.ciphertext as any;
          const userId = user?.id;
          const userCiphertext = ciphertexts?.[userId] ||
                                ciphertexts?.[String(userId)] ||
                                ciphertexts?.[Number(userId)] ||
                                null;

          if (userCiphertext) {
            const decrypted = await decrypt(userCiphertext);
            setLastMessages((prev) => ({
              ...prev,
              [chat.id]: decrypted
            }));
          }
        }
      });
    }, [chats, decrypt, user?.id, keysUnlocked]);

    return (
      <div className="flex-1 overflow-y-auto scrollbar-thin">
        {chats.length === 0 && (
          <div className="p-6 text-center text-sm text-muted-foreground">Нет чатов</div>
        )}
        {chats.map((chat) => {
          const members = chat.members ?? [];
          const otherMember = !chat.isGroup
          ? members.find((m) => String(m.id) !== String(currentUserId))
          : null;
          const isOnline = otherMember ? onlineUsers.has(otherMember.id) : false;
          const displayName = chat.isGroup ? (chat.name || 'Group Chat') : (otherMember?.username ?? 'Unknown');
          const initials = displayName.slice(0, 2).toUpperCase();
          const isCreator = chat.isGroup && members.some(m => String(m.id) === String(currentUserId) && chat.members?.find(mem => String(mem.id) === String(currentUserId)));

          return (
            <div
              key={chat.id}
              className={cn(
                "w-full flex items-center gap-3 px-4 py-3 hover:bg-accent/50 transition-colors border-b border-border group",
                selectedId === chat.id && "bg-accent"
              )}
            >
              <button
                onClick={() => onSelect(chat.id)}
                className="flex-1 flex items-center gap-3 text-left min-w-0"
              >
              <div className="relative">
                <Avatar className="h-11 w-11">
                  {chat.isGroup ? (
                    <AvatarFallback className="bg-primary/10 text-primary font-semibold">
                      <Users className="h-5 w-5" />
                    </AvatarFallback>
                  ) : (
                    <>
                      {otherMember?.avatarUrl ? (
                        <AvatarImage src={otherMember.avatarUrl} alt={displayName} />
                      ) : null}
                      <AvatarFallback className="bg-primary/10 text-primary font-semibold">
                        {initials}
                      </AvatarFallback>
                    </>
                  )}
                </Avatar>
                {isOnline && (
                  <span className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-success ring-2 ring-chat-sidebar" />
                )}
              </div>
              <div className="flex-1 min-w-0">
                <div className="font-medium truncate">{displayName}</div>
                <div className="text-xs text-muted-foreground truncate">
                  {lastMessages[chat.id] || (chat.lastMessage ? "🔒 расшифровка..." : "Нет сообщений")}
                </div>
              </div>
              {unreadCounts[chat.id] > 0 && (
                <Badge variant="default" className="ml-2 bg-primary text-primary-foreground">
                  {unreadCounts[chat.id]}
                </Badge>
              )}
            </button>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  className="p-2 opacity-0 group-hover:opacity-100 hover:bg-accent rounded transition-opacity"
                  onClick={(e) => e.stopPropagation()}
                >
                  <MoreVertical className="w-4 h-4" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {chat.isGroup ? (
                  <>
                    <DropdownMenuItem
                      onClick={() => setConfirmAction({ type: 'leave', chatId: chat.id, chatName: displayName })}
                      className="text-orange-600 focus:text-orange-600"
                    >
                      <LogOut className="w-4 h-4 mr-2" />
                      Выйти из чата
                    </DropdownMenuItem>
                    {String(chat.created_by) === String(currentUserId) && (
                      <DropdownMenuItem
                        onClick={() => setConfirmAction({ type: 'delete', chatId: chat.id, chatName: displayName })}
                        className="text-destructive focus:text-destructive"
                      >
                        <Trash2 className="w-4 h-4 mr-2" />
                        Удалить чат для всех
                      </DropdownMenuItem>
                    )}
                  </>
                ) : (
                  <DropdownMenuItem
                    onClick={() => setConfirmAction({ type: 'delete', chatId: chat.id, chatName: displayName })}
                    className="text-destructive focus:text-destructive"
                  >
                    <Trash2 className="w-4 h-4 mr-2" />
                    Удалить чат
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
          );
        })}

        <AlertDialog open={!!confirmAction} onOpenChange={() => setConfirmAction(null)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>
                {confirmAction?.type === 'delete' ? 'Удалить чат?' : 'Выйти из чата?'}
              </AlertDialogTitle>
              <AlertDialogDescription>
                {confirmAction?.type === 'delete'
                  ? `Чат "${confirmAction.chatName}" будет удален для всех участников вместе со всеми сообщениями. Это действие необратимо.`
                  : `Вы выйдете из группового чата "${confirmAction?.chatName}". Вы сможете вернуться, если вас снова добавят.`
                }
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Отмена</AlertDialogCancel>
              <AlertDialogAction
                onClick={() => {
                  if (confirmAction) {
                    if (confirmAction.type === 'delete') {
                      onDeleteChat(confirmAction.chatId);
                    } else {
                      onLeaveChat(confirmAction.chatId);
                    }
                    setConfirmAction(null);
                  }
                }}
                className={confirmAction?.type === 'delete' ? 'bg-destructive hover:bg-destructive/90' : ''}
              >
                {confirmAction?.type === 'delete' ? 'Удалить' : 'Выйти'}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    );
  }
