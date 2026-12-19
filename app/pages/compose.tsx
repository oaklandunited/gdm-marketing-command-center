import { Tabs, TabsContent, TabsList, TabsTrigger } from "../components/Tabs";
import { Skeleton } from "../components/Skeleton";
import { DraftEditor } from "../components/DraftEditor";
import { SpreadsheetImport } from "../components/SpreadsheetImport";
import { useComposerOptions } from "../helpers/useComposerOptions";
import styles from "./compose.module.css";

export default function ComposePage() {
  const options = useComposerOptions();
  return (
    <div className={styles.page}>
      <title>Compose | Command Center</title>
      <header className={styles.header}>
        <h1 className={styles.title}>Compose</h1>
        <p className={styles.subtitle}>Write one post or import a spreadsheet of them. Everything waits in Approvals until someone approves it.</p>
      </header>
      {options.error ? (
        <div className={styles.error}>Couldn't load your brands: {options.error.message}</div>
      ) : !options.data ? (
        <Skeleton className={styles.skeleton} />
      ) : (
        <Tabs defaultValue="write">
          <TabsList>
            <TabsTrigger value="write">Write a post</TabsTrigger>
            <TabsTrigger value="import">Import spreadsheet</TabsTrigger>
          </TabsList>
          <TabsContent value="write" className={styles.panel}>
            <DraftEditor brands={options.data.brands} />
          </TabsContent>
          <TabsContent value="import" className={styles.panel}>
            <SpreadsheetImport brands={options.data.brands} />
          </TabsContent>
        </Tabs>
      )}
    </div>
  );
}