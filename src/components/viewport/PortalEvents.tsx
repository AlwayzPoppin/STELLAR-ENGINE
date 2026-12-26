import { useLayoutEffect } from 'react';
import { useStore as useFiberStore, type RootState } from '@react-three/fiber';

export function PortalEvents({ hud = false }: { hud?: boolean }) {
  const portal = useFiberStore();
  useLayoutEffect(() => {
    // Fiber 9.6 recreates setEvents on every root update, closing over the entire
    // previous portal state. Keep updates local without retaining that chain.
    const setEvents: RootState['setEvents'] = events =>
      portal.setState(state => ({ events: { ...state.events, ...events } }));
    const unsubscribe = portal.subscribe(state => {
      if (state.setEvents !== setEvents) portal.setState({ setEvents });
    });
    portal.setState({ setEvents });
    if (hud) setEvents({
      compute(event, { pointer, raycaster, camera, size }) {
        pointer.set(2 * event.offsetX / size.width - 1, 1 - 2 * event.offsetY / size.height);
        raycaster.setFromCamera(pointer, camera);
      },
    });
    return unsubscribe;
  }, [portal, hud]);
  return null;
}
