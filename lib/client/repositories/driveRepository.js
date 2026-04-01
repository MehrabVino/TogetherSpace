"use client";

export function createDriveRepository(http, tokenStorage) {
  const baseUrl = process.env.NEXT_PUBLIC_API_URL || "";

  return {
    list(path = "") {
      return http.request(`/api/drive/items?path=${encodeURIComponent(path)}`);
    },
    createFolder(parentPath, name) {
      return http.request("/api/drive/folders", {
        method: "POST",
        body: JSON.stringify({ parentPath, name })
      });
    },
    rename(itemPath, name) {
      return http.request("/api/drive/items/rename", {
        method: "PATCH",
        body: JSON.stringify({ itemPath, name })
      });
    },
    remove(itemPath) {
      return http.request("/api/drive/items", {
        method: "DELETE",
        body: JSON.stringify({ itemPath })
      });
    },
    createShare(itemPath) {
      return http.request("/api/drive/share", {
        method: "POST",
        body: JSON.stringify({ itemPath })
      });
    },
    upload(parentPath, file, onProgress) {
      return new Promise((resolve, reject) => {
        const token = tokenStorage.get();
        const xhr = new XMLHttpRequest();
        xhr.open("POST", `${baseUrl}/api/drive/upload?path=${encodeURIComponent(parentPath || "")}`);
        if (token) xhr.setRequestHeader("Authorization", `Bearer ${token}`);
        xhr.setRequestHeader("Content-Type", "application/octet-stream");
        xhr.setRequestHeader("x-file-name", file.name);

        xhr.upload.onprogress = (event) => {
          if (!onProgress || !event.lengthComputable) return;
          onProgress({
            loaded: event.loaded,
            total: event.total,
            percent: Math.round((event.loaded / event.total) * 100)
          });
        };

        xhr.onerror = () => reject(new Error("Upload failed"));
        xhr.onload = () => {
          let json = {};
          try {
            json = JSON.parse(xhr.responseText || "{}");
          } catch {}
          if (xhr.status >= 200 && xhr.status < 300) {
            resolve(json);
            return;
          }
          reject(new Error(json.error || "Upload failed"));
        };

        file
          .arrayBuffer()
          .then((buffer) => xhr.send(buffer))
          .catch(() => reject(new Error("Upload failed")));
      });
    },
    download(itemPath, onProgress) {
      return new Promise((resolve, reject) => {
        const token = tokenStorage.get();
        const xhr = new XMLHttpRequest();
        xhr.open("GET", `${baseUrl}/api/drive/download?path=${encodeURIComponent(itemPath)}`);
        if (token) xhr.setRequestHeader("Authorization", `Bearer ${token}`);
        xhr.responseType = "blob";

        xhr.onprogress = (event) => {
          if (!onProgress || !event.lengthComputable) return;
          onProgress({
            loaded: event.loaded,
            total: event.total,
            percent: Math.round((event.loaded / event.total) * 100)
          });
        };

        xhr.onerror = () => reject(new Error("Download failed"));
        xhr.onload = async () => {
          if (xhr.status < 200 || xhr.status >= 300) {
            try {
              const text = await xhr.response.text();
              const json = JSON.parse(text || "{}");
              reject(new Error(json.error || "Download failed"));
              return;
            } catch {
              reject(new Error("Download failed"));
              return;
            }
          }

          const contentDisposition = xhr.getResponseHeader("content-disposition") || "";
          const match = /filename="?([^"]+)"?/i.exec(contentDisposition);
          const fileName = match?.[1] || "download";
          resolve({ blob: xhr.response, fileName });
        };

        xhr.send();
      });
    },
  };
}
