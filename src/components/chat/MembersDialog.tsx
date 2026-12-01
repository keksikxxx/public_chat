import { useState, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Button } from "@/components/ui/button";
import { UserPlus, UserMinus } from "lucide-react";
import { chatsApi, usersApi, ApiUser } from "@/services/api";
import { toast } from "sonner";
import { UserSelector } from "./UserSelector";

interface Member {
  id: string;
  username: string;
  avatarUrl?: string;
}

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  members: Member[];
  onlineUsers: Set<string>;
  chatId: string;
  isCreator: boolean;
  currentUserId: string;
  onMembersUpdate: (members: Member[]) => void;
  chatAvatarUrl?: string;
  onAvatarUpdate?: (avatarUrl: string | null) => void;
}

export function MembersDialog({
  open,
  onOpenChange,
  members,
  onlineUsers,
  chatId,
  isCreator,
  currentUserId,
  onMembersUpdate,
  chatAvatarUrl,
  onAvatarUpdate
}: Props) {
  const [showAddMember, setShowAddMember] = useState(false);
  const [loading, setLoading] = useState(false);
  const [availableUsers, setAvailableUsers] = useState<ApiUser[]>([]);
  const [selectedUser, setSelectedUser] = useState<string[]>([]);

  useEffect(() => {
    if (showAddMember && availableUsers.length === 0) {
      usersApi.list()
        .then((users) => {
          const memberIds = (members ?? []).map(m => String(m?.id)).filter(Boolean);
          const filtered = users.filter(u => !memberIds.includes(String(u.id)));
          setAvailableUsers(filtered);
        })
        .catch(() => toast.error("Не удалось загрузить пользователей"));
    }
  }, [showAddMember, members]);

  const handleKick = async (userId: string) => {
    if (!isCreator) return;

    setLoading(true);
    try {
      const result = await chatsApi.kickMember(chatId, userId);
      toast.success("Участник удален из чата");
      if (result.members && Array.isArray(result.members)) {
        onMembersUpdate(result.members);
      }
    } catch (error) {
      toast.error("Не удалось удалить участника");
    } finally {
      setLoading(false);
    }
  };

  const handleAddMember = async (userId: string) => {
    setLoading(true);
    try {
      const result = await chatsApi.addMember(chatId, userId);
      console.log('Add member result:', result);
      console.log('Members type:', typeof result.members, Array.isArray(result.members));

      toast.success("Участник добавлен в чат");

      if (result && result.members && Array.isArray(result.members) && result.members.length > 0) {
        console.log('Updating members:', result.members);
        onMembersUpdate(result.members);
        setShowAddMember(false);
        setSelectedUser([]);
        setAvailableUsers([]);
      } else {
        console.error('Invalid members data:', result);
        toast.error("Ошибка: неверный формат данных");
      }
    } catch (error: any) {
      console.error('Add member error:', error);
      toast.error(error.response?.data?.error || "Не удалось добавить участника");
    } finally {
      setLoading(false);
    }
  };

  const handleUserToggle = (userId: string) => {
    setSelectedUser([userId]);
    handleAddMember(userId);
  };

  if (showAddMember) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Добавить участника</DialogTitle>
            <DialogDescription>
              Выберите пользователя для добавления в чат
            </DialogDescription>
          </DialogHeader>

          <UserSelector
            users={availableUsers}
            selected={selectedUser}
            onToggle={handleUserToggle}
            multi={false}
          />

          <Button
            variant="outline"
            onClick={() => setShowAddMember(false)}
            disabled={loading}
          >
            Отмена
          </Button>
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Участники чата</DialogTitle>
          <DialogDescription>
            {(members ?? []).length} {(members ?? []).length === 1 ? 'участник' : (members ?? []).length < 5 ? 'участника' : 'участников'}
          </DialogDescription>
        </DialogHeader>

        <div className="flex gap-2 mb-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setShowAddMember(true)}
            className="flex-1"
            disabled={loading}
          >
            <UserPlus className="w-4 h-4 mr-2" />
            Добавить участника
          </Button>
        </div>

        <ScrollArea className="max-h-[400px] pr-4">
          <div className="space-y-2">
            {(members ?? []).filter(Boolean).map((member) => {
              if (!member) return null;
              const isOnline = onlineUsers.has(member.id);
              const initials = member.username?.slice(0, 2).toUpperCase() ?? '??';
              const isCurrentUser = String(member.id) === String(currentUserId);

              return (
                <div
                  key={member.id}
                  className="flex items-center gap-3 p-2 rounded-lg hover:bg-accent/50 transition-colors"
                >
                  <div className="relative">
                    <Avatar className="h-10 w-10">
                      {member.avatarUrl ? (
                        <AvatarImage src={member.avatarUrl} alt={member.username} />
                      ) : null}
                      <AvatarFallback className="bg-primary/10 text-primary font-semibold">
                        {initials}
                      </AvatarFallback>
                    </Avatar>
                    {isOnline && (
                      <span className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-success ring-2 ring-background" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="font-medium truncate">
                      {member.username}
                      {isCurrentUser && " (вы)"}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {isOnline ? "в сети" : "не в сети"}
                    </div>
                  </div>
                  {isCreator && !isCurrentUser && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleKick(member.id)}
                      disabled={loading}
                    >
                      <UserMinus className="w-4 h-4" />
                    </Button>
                  )}
                </div>
              );
            })}
          </div>
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
}
