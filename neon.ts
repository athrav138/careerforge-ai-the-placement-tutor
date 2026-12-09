import { defineConfig } from "@neon/config/v1";

export default defineConfig({
  // Declare your Neon services here
  auth: false,
  buckets: {
    // "private" is the default; use "public_read" for anonymous reads
    uploads: { access: "private" },
  },
  functions: {
    resumeproc: {
      name: "Resume upload processor",
      source: "src/functions/resume-processor.ts",
      externalPackages: [
        "mammoth",
        "pdf-parse/lib/pdf.js/v1.10.100/build/pdf.js",
      ],
    },
  },
  triggers: {
    "resume-upload-created": {
      type: "storage_object_created",
      function: "resumeproc",
      bucket: "uploads",
      prefix: "resumes/",
    },
  },
  // Branch policy: per-branch tuning
  branch: (branch) => {
    if (branch.isDefault) {
      // Default branch: no overrides, uses project defaults
      return {};
    }
    if (!branch.exists) {
      // New non-default branches: auto-expire
      // Run `neon checkout <name>` to create a new branch with these settings
      return { ttl: "7d" };
    }
    // Existing branch: no changes
    return {};
  },
});
