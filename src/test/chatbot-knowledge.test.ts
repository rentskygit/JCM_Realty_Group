import { describe, expect, it } from "vitest";
import { cleanBotText, findChatEntry, keywordReply, safeChatUrl } from "@/lib/chatbot-knowledge";
import { currentLanguage } from "@/components/site/LanguageSwitcher";

const stats = { count: 4, minRent: 1800, maxRent: 3200 };

describe("chatbot keyword fallback", () => {
  it("matches the knowledge base like the previous site", () => {
    expect(findChatEntry("Do you allow dogs?")?.id).toBe("pet_policy");
    expect(findChatEntry("How do I apply")?.id).toBe("how_to_apply");
    expect(findChatEntry("How many apartments do you have")?.id).toBe("apartments_count");
  });
  it("fills live data placeholders", () => {
    expect(keywordReply("how many apartments", stats).message).toContain("4 apartments");
    expect(keywordReply("price range", stats).message).toContain("$1,800");
  });
  it("falls back for unrelated questions", () =>
    expect(keywordReply("history of rome", stats).actions[0]?.url).toBe("/apartments"));
  it("strips HTML and markdown from model replies", () =>
    expect(cleanBotText("**Hi** <b>there</b><script>x</script><br>ok")).toBe("Hi there\nok"));
  it("only allows safe links", () => {
    expect(safeChatUrl("javascript:alert(1)")).toBeNull();
    expect(safeChatUrl("//evil.example")).toBeNull();
    expect(safeChatUrl("/apartments")).toBe("/apartments");
  });
});

describe("language switcher", () => {
  it("reads the Google Translate cookie", () => {
    expect(currentLanguage("a=1; googtrans=/en/es")).toBe("es");
    expect(currentLanguage("")).toBe("en");
    expect(currentLanguage("googtrans=/en/xx")).toBe("en");
  });
});
