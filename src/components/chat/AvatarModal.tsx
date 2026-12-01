import { useState, useRef, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Upload, Trash2, Loader2 } from "lucide-react";
import { usersApi } from "@/services/api";
import { toast } from "sonner";

interface AvatarModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  currentAvatarUrl?: string;
  username: string;
  onAvatarUpdated: (avatarUrl: string | null) => void;
}

export function AvatarModal({
  open,
  onOpenChange,
  currentAvatarUrl,
  username,
  onAvatarUpdated,
}: AvatarModalProps) {
  const [uploading, setUploading] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);


  useEffect(() => {
    if (open) {
    }
  }, [open, currentAvatarUrl, username]);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;


    if (file.size > 5 * 1024 * 1024) {
      toast.error("Файл слишком большой", {
        description: "Максимальный размер файла 5MB"
      });
      return;
    }


    if (!file.type.startsWith('image/')) {
      toast.error("Неверный формат файла", {
        description: "Можно загружать только изображения"
      });
      return;
    }


    const reader = new FileReader();
    reader.onload = (e) => {
      setPreviewUrl(e.target?.result as string);
    };
    reader.readAsDataURL(file);


    handleUpload(file);
  };

  const handleUpload = async (file: File) => {
    setUploading(true);
    try {
      const response = await usersApi.uploadAvatar(file);
      toast.success("Аватарка обновлена");
      onAvatarUpdated(response.avatarUrl);
      setPreviewUrl(null);
      onOpenChange(false);
    } catch (error: any) {
      toast.error("Не удалось загрузить аватарку");
      setPreviewUrl(null);
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await usersApi.deleteAvatar();
      toast.success("Аватарка удалена");
      onAvatarUpdated(null);
      onOpenChange(false);
    } catch (error) {
      toast.error("Не удалось удалить аватарку");
    } finally {
      setDeleting(false);
    }
  };

  const displayAvatarUrl = previewUrl || currentAvatarUrl;
  const initials = username.slice(0, 2).toUpperCase();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Аватарка профиля</DialogTitle>
          <DialogDescription>
            Загрузите изображение или удалите текущую аватарку
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col items-center gap-6 py-4">
          <Avatar className="h-32 w-32">
            {displayAvatarUrl ? (
              <AvatarImage src={displayAvatarUrl} alt={username} />
            ) : (
              <AvatarFallback className="bg-primary text-primary-foreground text-3xl font-semibold">
                {initials}
              </AvatarFallback>
            )}
          </Avatar>

          <div className="flex gap-3 w-full">
            <Button
              variant="outline"
              className="flex-1"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading || deleting}
            >
              {uploading ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Загрузка...
                </>
              ) : (
                <>
                  <Upload className="w-4 h-4 mr-2" />
                  Загрузить
                </>
              )}
            </Button>

            {currentAvatarUrl && (
              <Button
                variant="destructive"
                className="flex-1"
                onClick={handleDelete}
                disabled={uploading || deleting}
              >
                {deleting ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Удаление...
                  </>
                ) : (
                  <>
                    <Trash2 className="w-4 h-4 mr-2" />
                    Удалить
                  </>
                )}
              </Button>
            )}
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={handleFileSelect}
          />

          <p className="text-xs text-muted-foreground text-center">
            Поддерживаются форматы: JPEG, PNG, GIF, WebP
            <br />
            Максимальный размер: 5MB
          </p>
        </div>
      </DialogContent>
    </Dialog>
  );
}
