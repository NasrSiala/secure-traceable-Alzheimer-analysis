"""Architecture partagée entre l'entraînement et l'agent de prédiction."""

from saam.pipeline.agents.model import ECGResNet1D, ResidualBlock, parameter_count

__all__ = ["ECGResNet1D", "ResidualBlock", "parameter_count"]
