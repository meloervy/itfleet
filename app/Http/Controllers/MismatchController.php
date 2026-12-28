<?php

namespace App\Http\Controllers;

use App\Services\MatchingService;
use Inertia\Inertia;
use Inertia\Response;

class MismatchController extends Controller
{
    public function index(MatchingService $matchingService): Response
    {
        $mismatches = $matchingService->detectMismatches();
        $peerSwaps = $matchingService->findPeerSwaps();
        $rebalancePlan = $matchingService->optimizeFleet();

        return Inertia::render('Mismatches/Index', [
            'mismatches' => $mismatches,
            'peerSwaps' => $peerSwaps,
            'rebalancePlan' => $rebalancePlan,
            'threshold' => MatchingService::MATCH_THRESHOLD,
        ]);
    }
}
