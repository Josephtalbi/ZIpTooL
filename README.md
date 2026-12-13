
ZipTool is a high-performance CLI utility that brings the essential capabilities of modern archive tools like 7-Zip directly to your terminal. Developed on **Node.js** utilizing stream-based architecture, it provides developer-friendly, zero-fuss commands to compress files and directories, extract archives, view contents, test integrity, and monitor operation progress with a colorful, intuitive interface.


## 🚀 Key Features

* **📦 Comprehensive Compression & Extraction**: Compress single files, multiple files, or entire nested directories into `.zip` archives, and extract them anywhere with a single command.
* **⚡ 7-Zip Inspired CLI Experience**: Streamlined commands (`compress`, `extract`, `list`, `test`) mimicking classic power-user archiving tools.
* **📊 Real-time Progress Tracking**: Shows live progress bars, compression percentage, and throughput metrics for large file operations.
* **🪶 Highly Optimized & Stream-Driven**: Built using asynchronous streams (`node:fs`, `archiver`, and `yauzl`), ensuring minimal memory footprint even when handling gigabytes of data.
* **🎨 Colorized Terminal Feedback**: Clean, human-readable CLI outputs using `chalk`, featuring success markers (`✔`), informative alerts (`ℹ`), and clear error reporting (`✖`).
* **📏 Smart Formatting**: Automatic file size calculation (Bytes, KB, MB, GB, TB) and detailed operation summaries.

---

## 🛠️ Tech Stack & Dependencies

As seen in `ziptool.js`:

* **Runtime**: Node.js (v16+)
* **Core CLI Engine**: `commander` (robust option parsing and help menus)
* **Compression**: `archiver` (stream-based multi-format zip creation)
* **Extraction**: `yauzl` (fast, specification-compliant zip unzipping)
* **File System & Paths**: Native `node:fs` & `node:path`
* **UI & Aesthetics**: `chalk` (rich ANSI terminal styling)

---

## 💻 Installation & Setup

1. **Clone or download the project**:
```bash
git clone <your-repo-url>
cd ZipTool

```


2. **Install dependencies**:
```bash
npm install

```


3. **Make it executable globally** (Optional):
```bash
npm link
# or run directly with Node:
node ziptool.js --help

```



---

## 📖 Command Reference & Usage

### 1. Compress Files / Folders (`compress` | `c`)

Pack files, a folder, or multiple items into a single archive:

```bash
node ziptool.js compress <output.zip> <source-path...>

```

*Example:*

```bash
node ziptool.js compress backup.zip ./src ./docs readme.md

```

### 2. Extract Archive (`extract` | `x`)

Extract an archive completely or to a specific target directory:

```bash
node ziptool.js extract <archive.zip> [destination_folder]

```

*Example:*

```bash
node ziptool.js extract backup.zip ./extracted_files

```

### 3. List Archive Contents (`list` | `l`)

Inspect files, directory structure, and compressed sizes before extracting:

```bash
node ziptool.js list <archive.zip>

```

### 4. Test Archive Integrity (`test` | `t`)

Verify that an archive is not corrupted and matches CRC/size checks:

```bash
node ziptool.js test <archive.zip>

```

---

## ⚙️ How It Works Internally

1. **`commander` Initialization**: Defines arguments, options, aliases, and custom help menus.
2. **Dynamic Progress Calculations**: `formatBytes()` and `showProgress()` functions output interactive, live byte processing states during archive tasks.
3. **Stream Architecture**:
* For **Compression**: Pipes Node.js read streams through `archiver` into an `fs.createWriteStream` to ensure no RAM overflow.
* For **Extraction**: Leverages `yauzl`'s random-access entry reading to asynchronously write output files, preserving file permissions and folder hierarchies.
