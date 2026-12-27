import { OpenInDropdown } from "../OpenInDropdown";
import { NO_DRAG_STYLE } from "./constants";
import { PortsButton } from "./PortsButton";
import { StartStopGroup, type StartStopGroupProps } from "./StartStopGroup";

interface ControlsProps extends StartStopGroupProps {
  peerViaSsh: boolean;
}

export function Controls({ peerViaSsh, ...group }: ControlsProps) {
  const { project } = group;
  return (
    <>
      {project.isRemote && <PortsButton projectName={project.name} />}
      <div style={NO_DRAG_STYLE}>
        <OpenInDropdown projectPath={project.root} isRemote={project.isRemote} peerViaSsh={peerViaSsh} />
      </div>
      <StartStopGroup {...group} />
    </>
  );
}
