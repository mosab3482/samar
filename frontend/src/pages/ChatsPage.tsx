import { Link, useParams } from "react-router";
import { Rooftops } from "../components/brand/Rooftops";
import { ChatView } from "../components/chat/ChatView";
import { ConversationList } from "../components/chat/ConversationList";
import { cx } from "../lib/cx";
import { Empty, Spinner } from "../components/ui/controls";
import { useT } from "../i18n";
import { useConversations } from "../queries/conversations";

export default function ChatsPage() {
  const t = useT();
  const { conversationId } = useParams();
  const { data: conversations, isPending } = useConversations();
  const open = conversations?.find((c) => c.id === conversationId);

  return (
    <>
      <ConversationList className={cx("w-full md:w-80 lg:w-92", conversationId && "max-md:hidden")} openId={conversationId} />
      <main className={cx("relative flex min-w-0 flex-1", !conversationId && "max-md:hidden")}>
        {open ? (
          <ChatView key={open.id} conversation={open} />
        ) : isPending ? (
          <Spinner className="flex-1" />
        ) : (
          <div className="grid flex-1 place-items-center">
            {conversationId ? (
              <Empty title={t("error.NOT_FOUND")}>
                <Link to="/" className="font-medium text-lamp-text underline underline-offset-4">{t("goHome")}</Link>
              </Empty>
            ) : (
              <div className="w-full max-w-lg px-6">
                <Rooftops className="aspect-video w-full rounded-3xl bg-[#0b1524]" />
                <Empty title={t("pickChat")} body={conversations?.length ? undefined : t("pickChatBody")} />
              </div>
            )}
          </div>
        )}
      </main>
    </>
  );
}
