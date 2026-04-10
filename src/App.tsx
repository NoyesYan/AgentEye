import { useEffect } from "react";
import { useStore } from "./store/useStore";
import { NotchPanel } from "./components/notch/NotchPanel";

function App() {
  const init = useStore((s) => s.init);

  useEffect(() => {
    let cleanup: (() => void) | undefined;
    init().then((fn) => {
      cleanup = fn;
    });
    return () => cleanup?.();
  }, [init]);

  return <NotchPanel />;
}

export default App;
