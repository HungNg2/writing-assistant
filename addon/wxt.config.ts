import { defineConfig } from "wxt";

export default defineConfig({
  manifestVersion: 3,
  manifest: ({ browser }) => ({
    name: "Trợ lý viết",
    description: "Xem nghĩa của từ, sửa câu và đổi sắc thái khi viết tiếng Đức và tiếng Anh.",
    ...(browser === "firefox"
      ? {
          browser_specific_settings: {
            gecko: {
              id: "writing-assistant@personal.local",
              strict_min_version: "142.0",
              // Text the user clicks on goes to the owner's own server.
              data_collection_permissions: { required: ["personalCommunications", "websiteContent"] },
            },
          },
        }
      : { minimum_chrome_version: "120" }),
  }),
});
