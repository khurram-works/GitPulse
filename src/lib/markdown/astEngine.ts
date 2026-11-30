import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkGfm from "remark-gfm";
import remarkStringify from "remark-stringify";
import { visit } from "unist-util-visit";
import type { Root, Content, Heading, ListItem, PhrasingContent } from "mdast";

export interface TaskItemNode {
  index: number;
  label: string;
  checked: boolean;
}

export interface SpecValidationResult {
  hasH1Title: boolean;
  foundH2Headings: string[];
  missingRecommendedSections: string[];
}

const RECOMMENDED_SPEC_SECTIONS = [
  "overview",
  "scope",
  "architecture",
  "data model",
  "api"
];

function createProcessor() {
  return unified()
    .use(remarkParse)
    .use(remarkGfm, {
      tablePipeAlign: true,
      tableCellPadding: true
    })
    .use(remarkStringify);
}

export function parseMarkdownAst(markdown: string): Root {
  const processor = createProcessor();
  return processor.parse(markdown) as Root;
}

export function serializeMarkdownAst(tree: Root): string {
  const processor = createProcessor();
  return processor.stringify(tree);
}

function extractPlainText(nodes: Content[] | PhrasingContent[]): string {
  const parts: string[] = [];

  for (const node of nodes) {
    if ("value" in node && typeof node.value === "string") {
      parts.push(node.value);
    } else if ("children" in node && Array.isArray(node.children)) {
      parts.push(extractPlainText(node.children as Content[]));
    }
  }

  return parts.join("").replace(/\s+/g, " ").trim();
}

export function extractTaskItems(markdown: string): TaskItemNode[] {
  const tree = parseMarkdownAst(markdown);
  const tasks: TaskItemNode[] = [];
  let taskIndex = 0;

  visit(tree, "listItem", (node: ListItem) => {
    if (typeof node.checked === "boolean") {
      const label = extractPlainText(node.children) || `Task ${taskIndex + 1}`;
      tasks.push({
        index: taskIndex,
        label,
        checked: node.checked
      });
      taskIndex += 1;
    }
  });

  return tasks;
}

export function toggleTaskCheckboxInMarkdown(markdown: string, targetTaskIndex: number): string {
  if (targetTaskIndex < 0) return markdown;

  const tree = parseMarkdownAst(markdown);
  let currentIndex = 0;
  let mutated = false;

  visit(tree, "listItem", (node: ListItem) => {
    if (typeof node.checked === "boolean") {
      if (currentIndex === targetTaskIndex) {
        node.checked = !node.checked;
        mutated = true;
      }
      currentIndex += 1;
    }
  });

  if (!mutated) return markdown;
  return serializeMarkdownAst(tree);
}

export function validateSpecStructure(markdown: string): SpecValidationResult {
  const tree = parseMarkdownAst(markdown);
  let hasH1Title = false;
  const foundH2Headings: string[] = [];

  visit(tree, "heading", (node: Heading) => {
    const headingText = extractPlainText(node.children);
    if (!headingText) return;

    if (node.depth === 1) {
      hasH1Title = true;
    } else if (node.depth === 2) {
      foundH2Headings.push(headingText);
    }
  });

  const normalizedH2s = foundH2Headings.map((h) => h.toLowerCase());
  const missingRecommendedSections = RECOMMENDED_SPEC_SECTIONS.filter(
    (reqSec) => !normalizedH2s.some((h) => h.includes(reqSec))
  );

  return {
    hasH1Title,
    foundH2Headings,
    missingRecommendedSections
  };
}