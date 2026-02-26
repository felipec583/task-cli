#!/usr/bin/env node
import * as path from "path";
import * as fs from "node:fs/promises";

type TaskStatus = "todo" | "in-progress" | "done";
const uniqueStatus = new Set(["in-progress", "done", "todo"]);
const jsonPath = path.resolve("./tasks.json");
const [input, arg, task] = process.argv.slice(2);

interface TaskItem {
  id: number;
  description: string;
  status: TaskStatus;
  createdAt: Date;
  updatedAt: Date;
}

interface TaskUpdate {
  id: number;
  description?: string;
  status?: string;
}

interface ErrorFile extends Error {
  code: string;
}

interface TaskItemParams {
  tasks: TaskItem[];
  taskDescription: string;
}

function isTaskStatus(status: string): status is TaskStatus {
  return uniqueStatus.has(status);
}

const findTask = ({ tasks, id }: { tasks: TaskItem[]; id: number }) => {
  const foundTaskIndex = tasks.findIndex((t) => t.id === id);
  const foundTask = tasks[foundTaskIndex];
  if (!foundTask) return;

  return foundTask;
};
const taskAction = {
  help: input === "--help",
  status: input === "list" && arg,
  list: input === "list",
  add: input === "add" && typeof arg === "string",
  update: input === "update" && arg && task,
  delete: input === "delete" && arg,
  mark: input?.startsWith("mark"),
};

async function handleInput() {
  if (taskAction.help) {
    showCliCommands();
    return;
  }

  if (taskAction.list) {
    await showTasks();
  }

  if (taskAction.status) {
    if (arg && isTaskStatus(arg)) {
      await showTasks(arg);
      return;
    } else {
      console.log(
        "Invalid task status option. Enter done, todo or in-progress",
      );
      return;
    }
  }
  if (arg) {
    if (taskAction.add) {
      await createTask(arg);
    }
    if (taskAction.update) {
      await updateTask({ id: +arg, description: task });
    }
    if (taskAction.delete) {
      deleteTask(+arg);
    }
    if (taskAction.mark) {
      const status = input!.split("-").slice(1).join("-");
      if (isTaskStatus(status)) {
        await updateTask({ id: +arg, status: status as TaskStatus });
      } else {
        console.log("Invalid task status option. Enter");
      }
    }
  }
}
function showCliCommands() {
  console.log("Task-ClI commands");
  console.log("----------------------------");
  console.log(
    `Placeholders: 
    - $id => task id 
    - $description  
    - $status: [to-do, in-progress, done] \n`,
  );
  console.log("*** *** *** ");
  console.log("task-cli list: show existing tasks \n");
  console.log("task-cli add: create new task \n");
  console.log("task-cli delete $id: delete task \n");
  console.log("task-cli mark $id $status: set task status \n");
  console.log(
    "task-cli update $id $description: Update task description with its id \n ",
  );
  console.log("*** *** *** ");
}
async function getTasks(): Promise<TaskItem[]> {
  try {
    const file = await fs.readFile(jsonPath, "utf-8");
    return JSON.parse(file);
  } catch (error) {
    throw error;
  }
}

async function showTasks(status?: TaskStatus) {
  try {
    const tasks = await getTasks();
    if (status) {
      const tasksFilteredByStatus = tasks.filter((t) => t.status === status);
      for (const task of tasksFilteredByStatus) {
        console.log(task);
      }
      return;
    }
    if (tasks.length === 0) {
      console.log("There are no tasks");
      return;
    }
    for (const element of tasks) {
      console.log(element);
    }
  } catch (error) {
    handleErrors({ error });
  }
}

async function createTask(description: string) {
  try {
    const tasks = await getTasks();
    await addTaskItemToTasks({ tasks, taskDescription: description });
  } catch (err) {
    if ((err as ErrorFile).code === "ENOENT") {
      await createJsonFile();
      const tasks = await getTasks();
      await addTaskItemToTasks({ tasks, taskDescription: description });
    }
  }
}
const createTaskId = (tasks: TaskItem[]): number => {
  const existingIds = tasks.map((t) => t.id);
  const idsLength = existingIds.length;
  let newId = 1;
  if (!tasks.length) {
    return newId;
  }
  const lastTaskId = existingIds[idsLength - 1];
  if (lastTaskId) {
    newId = lastTaskId + 1;
  } else {
    newId = idsLength;
  }
  return newId;
};

async function addTaskItemToTasks(params: TaskItemParams) {
  const { tasks, taskDescription } = params;
  const id = createTaskId(tasks);
  const newTask: TaskItem = {
    id,
    createdAt: new Date(),
    updatedAt: new Date(),
    status: "todo",
    description: taskDescription,
  };
  tasks.push(newTask);
  await updateJsonFile(tasks);
  console.log(` Task added successfully (ID: ${newTask.id})`);
}

async function updateJsonFile(tasks: TaskItem[]) {
  await fs.writeFile(jsonPath, JSON.stringify(tasks));
}

async function updateTask(params: TaskUpdate) {
  try {
    const { id } = params;
    const taskPromise = getTasks();
    const currentDate = new Date();

    if (isNaN(id)) {
      console.log("Invalid id");
      return;
    }

    const tasks = await taskPromise;
    const foundTask = findTask({ tasks, id });

    if (!foundTask) {
      console.log(
        `This task ${id} doesnt exist. Please check with task-cli list`,
      );
      return;
    }

    if (params.status && isTaskStatus(params.status)) {
      foundTask.status = params.status;
      foundTask.updatedAt = currentDate;
      await updateJsonFile(tasks);
      console.log(
        `✅ Task ${id} updated successfully with status ${params.status}`,
      );
      return;
    }

    if (params.description && params.description.trim() !== "") {
      const updatedTaskDescription = params.description;
      foundTask.description = updatedTaskDescription;
      foundTask.updatedAt = currentDate;
      await updateJsonFile(tasks);
      console.log(`✅ Task ${id} updated successfully`);

      return;
    }
  } catch (error) {
    handleErrors({ error });
  }
}

async function deleteTask(id: number) {
  try {
    const tasks = await getTasks();
    if (!tasks.length) {
      console.log("There are no tasks registered. Create one");
    }
    const foundTask = findTask({ tasks, id });
    if (!foundTask) {
      console.log("Not found task");
      return;
    }

    const cleanedTasks = tasks.filter((t) => t.id !== foundTask.id);
    await updateJsonFile(cleanedTasks);
    console.log(`Deleted task ${foundTask.id}`);
  } catch (error: unknown) {
    handleErrors({ error });
  }
}

function handleErrors({
  error,
  message,
}: {
  error: unknown;
  message?: string;
}) {
  const errorCheck = (error as ErrorFile).code === "ENOENT";
  const errorMessage = message
    ? message
    : "There are no tasks registered. Create one";
  if (error instanceof Error) {
    if (errorCheck) {
      console.log(errorMessage);
      return;
    } else {
      console.log(error.message);
      return;
    }
  }
}

async function createJsonFile() {
  const tasks: TaskItem[] = [];
  await fs.writeFile(jsonPath, JSON.stringify(tasks));
}

handleInput();
